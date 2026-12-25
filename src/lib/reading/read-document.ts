import { clientFor } from "../clients";
import { readFile } from "node:fs/promises";
import { and, eq, notExists, sql } from "drizzle-orm";
import { z } from "zod";
import type { ExtractionResponse, ReadInput } from "../ai/adapter";
import { getAdapter } from "../ai";
import { ReadError, toReadError } from "../ai/errors";
import { handleResponse, type Handled } from "../ai/handle-response";
import type { AiMode } from "../ai/mode";
import { billed } from "../ai/pricing";
import { getDb, type Transaction } from "../db";
import {
  auditEvents,
  documents,
  extractions,
  lineItems,
  taxLines,
  usageDaily,
  workspaces,
} from "../db/schema";
import { getEnv } from "../env";
import { modelInput } from "../files/image";
import { sampleById } from "../files/samples";
import { getStorage } from "../files/storage";
import { LIMITS, refuseRead, reserveSpend } from "../limits/rules";
import { visibleTo, type Person } from "../people";
import type { Flag } from "../validation";
import { todayIn } from "../validation/dates";
import { saveChecks } from "./checks";
import { move } from "./move";
import { before } from "./status";
import { documentColumns, rowsOf } from "./values";

type Doc = typeof documents.$inferSelect;

const count = z.int().min(0).max(10_000_000);
const Usage = z.strictObject({
  input_tokens: count,
  output_tokens: count,
  cache_read_input_tokens: count,
  cache_creation_input_tokens: count,
});

interface Done {
  aiMode: AiMode;
  extractionId: string;
  durationMs: number;
  costUsd: string;
  estLiveCostUsd: string;
}
export type ReadResult =
  | (Done & { ok: true; status: "needs_review"; flags: Flag[] })
  | { ok: false; http: number; code: string; message: string; retryAfter?: number };

const BY_HAND = "This document couldn't be read automatically. You can enter the fields by hand.";
const TOO_LONG = "Reading took too long. Try again, or enter the fields by hand.";
const NOT_NOW =
  "Reading isn't working right now. Try again in a minute, or enter the fields by hand.";

const refused = (http: number, code: string, message: string, retryAfter?: number): ReadResult => ({
  ok: false,
  http,
  code,
  message,
  ...(retryAfter && { retryAfter }),
});
const notNow = (doc: Pick<Doc, "status">) =>
  refused(
    409,
    "wrong_status",
    doc.status === "extracting"
      ? "This document is being read already."
      : "This document has already been read.",
  );

/**
 * Reads one document and fills it in. Everything that can say no comes before anything starts or
 * costs money.
 */
export async function readDocument(request: {
  user: Person;
  documentId: string;
  visitor: string;
}): Promise<ReadResult> {
  const { user, documentId, visitor } = request;
  const db = getDb();
  await failStuck(user.workspace_id);
  const doc = await db.query.documents.findFirst({
    where: and(eq(documents.id, documentId), visibleTo(user)),
  });
  if (!doc) return refused(404, "not_found", "This document isn't here.");
  if (doc.expires_at && doc.expires_at <= new Date())
    return refused(410, "expired", "Uploaded files are deleted after 24 hours. This one is gone.");

  if (!before("extracting").includes(doc.status)) return notNow(doc);

  const adapter = getAdapter();
  if (!adapter.canRead({ document: asInput(doc) }))
    return refused(
      409,
      "needs_key",
      "This file isn't one of the 19 samples. In demo mode Countwren reads only the samples. Add your own Anthropic key to read your own documents.",
    );
  const refusal = await refuseRead(adapter.mode, visitor);
  if (refusal) return overLimit(refusal, adapter.mode);
  const spend = adapter.mode === "live" ? await reserveSpend() : null;
  if (adapter.mode === "live" && !spend) return overLimit("spend_cap", adapter.mode);

  // Only one request can win this, however many arrive together.
  if (!(await claim(doc, user.id))) {
    await spend?.settle("0");
    return notNow({ status: "extracting" });
  }

  const workspace = (await db.query.workspaces.findFirst({
    where: eq(workspaces.id, user.workspace_id),
  }))!;
  let response: ExtractionResponse;
  try {
    response = await adapter.extractDocument({
      document: asInput(doc),
      today: todayIn(workspace.timezone),
      loadFile: () => fileForReading(doc),
    });
  } catch (caught) {
    const error = toReadError(caught);
    // After a timeout nobody knows what was billed, so the amount set aside stays counted.
    if (error.code !== "timeout") await spend?.settle("0");
    console.error("reading failed", {
      document: doc.id,
      code: error.code,
      request: error.requestId,
    });
    await recordError(doc, adapter.mode, error);
    return error.code === "timeout"
      ? refused(504, "timeout", TOO_LONG)
      : refused(503, error.code, NOT_NOW, 20);
  }

  const cost = billed(response.attempts);
  await spend?.settle(cost);
  const handled = handleResponse(response);
  try {
    return await save(doc, { mode: adapter.mode, response, handled, cost });
  } catch (error) {
    // Whatever went wrong, the document must not look as if it were still being read.
    await getDb().transaction((tx) => move(tx, doc.id, "extracting", "failed"));
    throw error;
  }
}

const asInput = (doc: Doc): ReadInput["document"] => ({
  id: doc.id,
  sha256: doc.sha256,
  filename: doc.filename,
  mime: doc.mime,
  pageCount: doc.page_count,
});

function overLimit(refusal: "rate_limited" | "spend_cap", mode: AiMode): ReadResult {
  if (refusal === "spend_cap")
    return refused(
      429,
      refusal,
      "The demo has reached today's limit. Processed samples are still there to review and export.",
    );
  return refused(
    429,
    refusal,
    mode === "live"
      ? `You've read ${LIMITS.liveReads} documents today, the demo limit. Try a sample that's already processed, or come back tomorrow.`
      : `You've read ${LIMITS.reads} documents today, the demo limit. Come back tomorrow.`,
  );
}

const claim = (doc: Doc, userId: string) =>
  getDb().transaction((tx) => move(tx, doc.id, doc.status, "extracting", userId));

export const OwnKeyResult = z.strictObject({
  model: z.string().regex(/^[a-z0-9.-]{1,60}$/),
  stopReason: z.string().max(60).nullable(),
  /** The text of the answer. handle-response.ts decides what it is worth. */
  output: z.string().max(400_000),
  usage: Usage,
  attempts: z.array(z.strictObject({ model: z.string().max(80), usage: Usage })).max(10),
  durationMs: z.int().min(0).max(3_600_000),
});

/**
 * Takes in a reading that the visitor's browser made with their own key. It gets the same checks
 * as any other. The key itself never comes here.
 */
export async function saveOwnKeyReading(request: {
  user: Person;
  documentId: string;
  visitor: string;
  result: z.infer<typeof OwnKeyResult>;
}): Promise<ReadResult> {
  const { user, documentId, visitor, result } = request;
  if (!getEnv().NEXT_PUBLIC_ALLOW_BYOK) return refused(404, "not_found", "This isn't switched on.");
  const doc = await getDb().query.documents.findFirst({
    where: and(eq(documents.id, documentId), visibleTo(user)),
  });
  // Samples are read by the server, so nobody can put words into one.
  if (!doc || doc.storage !== "blob") return refused(404, "not_found", "This document isn't here.");
  if (doc.expires_at && doc.expires_at <= new Date())
    return refused(410, "expired", "Uploaded files are deleted after 24 hours. This one is gone.");
  if (!before("extracting").includes(doc.status)) return notNow(doc);
  const refusal = await refuseRead("byok", visitor);
  if (refusal) return overLimit(refusal, "byok");
  if (!(await claim(doc, user.id))) return notNow({ status: "extracting" });

  const response: ExtractionResponse = { ...result, fixtureId: null };
  const attempts = result.attempts.length > 0 ? result.attempts : [result];
  try {
    return await save(doc, {
      mode: "byok",
      response,
      handled: handleResponse(response),
      cost: billed(attempts),
    });
  } catch (error) {
    await getDb().transaction((tx) => move(tx, doc.id, "extracting", "failed"));
    throw error;
  }
}

/** A server that stopped half way leaves documents "being read". After 3 minutes they can be retried. */
export async function failStuck(workspaceId?: string): Promise<void> {
  await getDb().transaction(async (tx) => {
    const started = tx
      .select({ one: sql`1` })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.document_id, documents.id),
          eq(auditEvents.new_value, "extracting"),
          sql`${auditEvents.created_at} > now() - interval '3 minutes'`,
        ),
      );
    const stuck = await tx
      .select({ id: documents.id })
      .from(documents)
      .where(
        and(
          eq(documents.status, "extracting"),
          workspaceId ? eq(documents.workspace_id, workspaceId) : undefined,
          notExists(started),
        ),
      );
    for (const { id } of stuck) await move(tx, id, "extracting", "failed");
  });
}

async function fileForReading(doc: Doc): Promise<Uint8Array> {
  if (doc.storage === "blob") {
    const bytes = await getStorage().get(doc.model_input_blob_key ?? doc.blob_key!);
    if (!bytes) throw new ReadError("unavailable");
    return bytes;
  }
  const sample = sampleById(doc.sample_id!);
  if (!sample) throw new ReadError("unavailable");
  const bytes = await readFile(/* turbopackIgnore: true */ sample.path);
  if (doc.mime === "application/pdf") return bytes;
  const copy = await modelInput(bytes);
  if (!copy) throw new ReadError("unavailable");
  return copy;
}

const sourceOf = { fixture: "fixture_estimate", live: "api", byok: "browser_reported" } as const;

async function recordError(doc: Doc, mode: AiMode, error: ReadError) {
  await getDb().transaction(async (tx) => {
    // It can have reached its 24 hours in the meantime.
    const [left] = await tx
      .select({ id: documents.id })
      .from(documents)
      .where(eq(documents.id, doc.id))
      .for("update");
    if (!left) return;
    await tx.insert(extractions).values({
      document_id: doc.id,
      model: getEnv().ANTHROPIC_MODEL,
      ai_mode: mode,
      outcome: "error",
      usage_source: sourceOf[mode],
      error_message: [error.code, error.requestId].filter(Boolean).join(" "),
    });
    await move(tx, doc.id, "extracting", "failed");
  });
}

interface Reading {
  mode: AiMode;
  response: ExtractionResponse;
  handled: Handled;
  cost: string;
}

async function save(doc: Doc, reading: Reading): Promise<ReadResult> {
  const { mode, response, handled, cost } = reading;
  const { extraction } = handled;
  const costUsd = mode === "live" ? cost : "0.00000";
  return getDb().transaction(async (tx) => {
    const [workspace] = await tx
      .select({ timezone: workspaces.timezone })
      .from(workspaces)
      .where(eq(workspaces.id, doc.workspace_id))
      .for("update");
    const now = await tx.query.documents.findFirst({ where: eq(documents.id, doc.id) });
    await countUsage(tx, doc.workspace_id, reading, costUsd);
    if (!now) return refused(410, "expired", "This document was deleted while it was being read.");

    const [saved] = await tx
      .insert(extractions)
      .values({
        document_id: doc.id,
        model: response.model,
        ai_mode: mode,
        fixture_id: response.fixtureId,
        outcome: handled.outcome,
        stop_reason: response.stopReason,
        output: handled.raw,
        confidence: extraction?.confidence,
        issues: extraction?.issues,
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        cache_read_tokens: response.usage.cache_read_input_tokens,
        cache_write_tokens: response.usage.cache_creation_input_tokens,
        usage_source: sourceOf[mode],
        cost_usd: costUsd,
        est_live_cost_usd: cost,
        duration_ms: response.durationMs,
      })
      .returning({ id: extractions.id });
    const done: Done = {
      aiMode: mode,
      extractionId: saved!.id,
      durationMs: response.durationMs,
      costUsd,
      estLiveCostUsd: cost,
    };

    if (!extraction) {
      await move(tx, doc.id, "extracting", "failed");
      return handled.outcome === "max_tokens"
        ? refused(422, "max_tokens", TOO_LONG)
        : refused(422, handled.outcome, BY_HAND);
    }
    if (!(await move(tx, doc.id, "extracting", "needs_review"))) return notNow(now);
    await tx
      .update(documents)
      .set({
        ...documentColumns(extraction),
        client_id: (await clientFor(tx, doc.workspace_id, extraction.buyer)) ?? now.client_id,
        current_extraction_id: saved!.id,
        extracted_at: new Date(),
      })
      .where(eq(documents.id, doc.id));
    await tx.delete(lineItems).where(eq(lineItems.document_id, doc.id));
    await tx.delete(taxLines).where(eq(taxLines.document_id, doc.id));
    if (extraction.line_items.length > 0)
      await tx.insert(lineItems).values(rowsOf(doc.id, extraction.line_items));
    if (extraction.tax_lines.length > 0)
      await tx.insert(taxLines).values(rowsOf(doc.id, extraction.tax_lines));
    const flags = await saveChecks(
      tx,
      doc,
      { ...extraction, extraction_invalid: handled.outcome === "invalid" },
      workspace!.timezone,
    );
    await tx.insert(auditEvents).values({
      document_id: doc.id,
      action: "extract",
      note: mode === "fixture" ? "Sample result" : response.model,
    });
    return { ...done, ok: true, status: "needs_review", flags };
  });
}

/** Adds one reading to the day's figures. */
async function countUsage(
  tx: Transaction,
  workspace_id: string,
  { mode, response, cost }: Reading,
  costUsd: string,
) {
  const { usage, durationMs } = response;
  const t = usageDaily;
  const more = {
    documents: 1,
    extractions: 1,
    input_tokens: usage.input_tokens,
    output_tokens: usage.output_tokens,
    cache_read_tokens: usage.cache_read_input_tokens,
    cache_write_tokens: usage.cache_creation_input_tokens,
    cost_usd: costUsd,
    est_live_cost_usd: cost,
  };
  await tx
    .insert(t)
    .values({
      workspace_id,
      day: new Date().toISOString().slice(0, 10),
      ai_mode: mode,
      ...more,
      avg_duration_ms: durationMs,
    })
    .onConflictDoUpdate({
      target: [t.workspace_id, t.day, t.ai_mode],
      set: {
        ...Object.fromEntries(
          (Object.keys(more) as (keyof typeof more)[]).map((column) => [
            column,
            sql`${t[column]} + ${more[column]}`,
          ]),
        ),
        avg_duration_ms: sql`round((${t.avg_duration_ms}::numeric * ${t.extractions} + ${durationMs}) / (${t.extractions} + 1))`,
      },
    });
}
