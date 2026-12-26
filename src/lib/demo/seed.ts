import { createHash } from "node:crypto";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import type { Extraction } from "../ai/extraction-schema.ts";
import { costOf, type Usage } from "../ai/pricing.ts";
import type { Database, Transaction } from "../db/index.ts";
import * as t from "../db/schema.ts";
import { formatShortDate } from "../format/dates.ts";
import { FIRMS } from "../samples/firms.ts";
import { runAll, type Flag } from "../validation/index.ts";
import { normaliseInvoiceNumber, normaliseSupplier } from "../validation/normalise.ts";
import { documentColumns, rowsOf } from "../reading/values.ts";
import { BATCH, CLIENTS, exportedAt, EXPORTS, PEOPLE, STEPS, type Person } from "./plan.ts";

const MODEL = "claude-opus-5-6";
const TIMEZONE = "Europe/London";

export interface SeedSample {
  id: string;
  filename: string;
  sha256: string;
  sizeBytes: number;
  pageCount: number;
  extraction: Extraction;
}

export interface SeedOptions {
  samples: SeedSample[];
}

/** The same name always gets the same id, so links to the demo keep working after a reset. */
export function demoId(name: string): string {
  const hex = createHash("sha256").update(`countwren demo ${name}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export const WORKSPACE = demoId("workspace");
const personId = (person: Person) => demoId(`user ${person}`);
const documentId = (sample: string) => demoId(`document ${sample}`);
const refOf = (sample: string) => `D-00${sample.slice(1)}`;
const seconds = (iso: string, more: number) => new Date(Date.parse(iso) + more * 1000);

/** Typical usage for a live read of this document: an estimate, never a measurement. */
function estimate(sample: SeedSample): { usage: Usage; ms: number } {
  const photo = sample.filename.endsWith(".jpg");
  const [input, output, ms] = photo
    ? [2600, 2000, 8_200]
    : sample.pageCount > 1
      ? [5500, 4500, 16_800]
      : [2500, 2400, 9_400];
  return {
    usage: {
      input_tokens: input,
      output_tokens: output,
      cache_read_input_tokens: 2500,
      cache_creation_input_tokens: 0,
    },
    ms,
  };
}

/** The checks, run as they ran on the day: only documents that had already arrived can match. */
function check(sample: SeedSample, samples: SeedSample[]): Flag[] {
  const uploaded = STEPS[sample.id]!.uploaded;
  return runAll(sample.extraction, {
    today: uploaded.slice(0, 10),
    findDuplicate: (supplier, number) => {
      const match = samples.find((other) => {
        const step = STEPS[other.id]!;
        const { supplier: s, invoice_number: n } = other.extraction;
        return (
          step.uploaded < uploaded &&
          step.outcome?.status !== "rejected" &&
          s.name !== null &&
          n !== null &&
          normaliseSupplier(s.name) === supplier &&
          normaliseInvoiceNumber(n) === number
        );
      });
      if (!match) return null;
      const { outcome } = STEPS[match.id]!;
      return {
        id: documentId(match.id),
        ref: refOf(match.id),
        state: outcome ? `approved on ${formatShortDate(outcome.at)}` : "waiting for review",
      };
    },
  });
}

export interface Account {
  person: Person;
  passwordHash: string;
}

/** Creates the workspace, people, clients and sign-ins if they're missing, and updates them if not. */
export async function seedPeople(db: Database | Transaction, signIns: Account[]): Promise<void> {
  const workspace = { name: FIRMS.practice.name, timezone: TIMEZONE, retention_days: 30 };
  await db
    .insert(t.workspaces)
    .values({ id: WORKSPACE, ...workspace })
    .onConflictDoUpdate({ target: t.workspaces.id, set: workspace });
  for (const [person, details] of Object.entries(PEOPLE) as [Person, (typeof PEOPLE)[Person]][])
    await db
      .insert(t.users)
      .values({
        id: personId(person),
        workspace_id: WORKSPACE,
        email_verified: true,
        ...details,
      })
      .onConflictDoUpdate({ target: t.users.id, set: details });
  for (const { person, passwordHash } of signIns)
    await db
      .insert(t.accounts)
      .values({
        id: demoId(`account ${person}`),
        user_id: personId(person),
        account_id: personId(person),
        provider_id: "credential",
        password: passwordHash,
      })
      .onConflictDoUpdate({ target: t.accounts.id, set: { password: passwordHash } });
}

export interface ResetOptions extends SeedOptions {
  /** Leaves what visitors brought themselves: their uploads, and the lists of their exports. */
  keepUploads?: boolean;
}

/**
 * Nothing can change in the demo workspace until the transaction ends. Every change to a document
 * takes the first lock, and noting that somebody is at work (use.ts) waits for the second.
 * Signing in doesn't wait.
 */
export async function lockDemo(tx: Transaction): Promise<void> {
  await tx
    .select({ id: t.workspaces.id })
    .from(t.workspaces)
    .where(eq(t.workspaces.id, WORKSPACE))
    .for("update");
  await tx
    .select({ id: t.users.id })
    .from(t.users)
    .where(eq(t.users.workspace_id, WORKSPACE))
    .orderBy(t.users.id)
    .for("no key update");
}

/**
 * Puts the demo workspace back to its first state, in one transaction: documents, exports
 * and usage. People stay signed in. Running it twice gives the same result.
 */
export async function resetDemo(db: Database, options: ResetOptions): Promise<void> {
  await db.transaction(async (tx) => {
    await lockDemo(tx);
    await putBack(tx, options);
  });
}

/** The reset itself, for a transaction that holds the locks. All rows of a table go in at once: a visitor may be waiting. */
export async function putBack(
  tx: Transaction,
  { samples, keepUploads = false }: ResetOptions,
): Promise<void> {
  const inDemo = eq(t.documents.workspace_id, WORKSPACE);
  const links = keepUploads ? await linksOfVisitors(tx, samples) : null;
  await tx
    .delete(t.exports_)
    .where(
      and(
        eq(t.exports_.workspace_id, WORKSPACE),
        keepUploads ? isNull(t.exports_.private_to) : undefined,
      ),
    );
  await tx
    .delete(t.documents)
    .where(and(inDemo, keepUploads ? eq(t.documents.storage, "bundled_sample") : undefined));
  if (!keepUploads) {
    await tx.delete(t.usageDaily).where(eq(t.usageDaily.workspace_id, WORKSPACE));
    await tx.delete(t.clients).where(eq(t.clients.workspace_id, WORKSPACE));
  }

  // Clients stay when uploads do, because uploads point at them. Nobody can change a client.
  await tx
    .insert(t.clients)
    .values(
      Object.entries(CLIENTS).map(([key, client]) => ({
        id: demoId(`client ${key}`),
        workspace_id: WORKSPACE,
        ...client,
      })),
    )
    .onConflictDoNothing();
  // In order of arrival, so a duplicate can point at the document that came first.
  const rows = samples
    .toSorted((a, b) => STEPS[a.id]!.uploaded.localeCompare(STEPS[b.id]!.uploaded))
    .map((sample) => rowsFor(sample, check(sample, samples)));
  await tx.insert(t.documents).values(rows.map((row) => row.document));
  await tx.insert(t.extractions).values(rows.map((row) => row.extraction));
  await tx
    .update(t.documents)
    .set({ current_extraction_id: t.extractions.id })
    .from(t.extractions)
    .where(
      and(
        inDemo,
        eq(t.documents.storage, "bundled_sample"),
        eq(t.extractions.document_id, t.documents.id),
      ),
    );
  await tx.insert(t.lineItems).values(rows.flatMap((row) => row.lines));
  await tx.insert(t.taxLines).values(rows.flatMap((row) => row.taxes));
  await tx.insert(t.flags).values(rows.flatMap((row) => row.flags));
  await tx.insert(t.auditEvents).values(rows.flatMap((row) => row.events));

  await insertExports(tx);
  if (links) await links.restore();
}

/**
 * A visitor's upload can be marked as a copy of a sample, and their exports can list samples. The
 * samples come back with the same ids, so those links can come back too.
 */
async function linksOfVisitors(tx: Transaction, samples: SeedSample[]) {
  const sampleIds = samples.map((sample) => documentId(sample.id));
  const copies = await tx
    .select({ id: t.flags.id, related: t.flags.related_document_id })
    .from(t.flags)
    .innerJoin(t.documents, eq(t.documents.id, t.flags.document_id))
    .where(and(eq(t.documents.storage, "blob"), inArray(t.flags.related_document_id, sampleIds)));
  const listed = await tx
    .select({
      export_id: t.exportDocuments.export_id,
      document_id: t.exportDocuments.document_id,
    })
    .from(t.exportDocuments)
    .innerJoin(t.exports_, eq(t.exports_.id, t.exportDocuments.export_id))
    .where(
      and(isNotNull(t.exports_.private_to), inArray(t.exportDocuments.document_id, sampleIds)),
    );
  return {
    async restore() {
      for (const { id, related } of copies)
        await tx.update(t.flags).set({ related_document_id: related }).where(eq(t.flags.id, id));
      if (listed.length > 0) await tx.insert(t.exportDocuments).values(listed);
    },
  };
}

/** Everything the database holds about one sample. */
function rowsFor(sample: SeedSample, flags: Flag[]) {
  const { id, extraction: x } = sample;
  const step = STEPS[id]!;
  const { usage, ms } = estimate(sample);
  const document_id = documentId(id);
  const extraction_id = demoId(`extraction ${id}`);
  const readAt = seconds(step.uploaded, Math.round(ms / 1000) + 2);
  const { outcome } = step;
  const exported = EXPORTS.find((file) => (file.samples as readonly string[]).includes(id));
  const approved = outcome && outcome.status !== "rejected";

  const document: typeof t.documents.$inferInsert = {
    id: document_id,
    workspace_id: WORKSPACE,
    client_id: demoId(`client ${step.client}`),
    ref: refOf(id),
    status: outcome?.status ?? "needs_review",
    source: "seed",
    storage: "bundled_sample",
    sample_id: id,
    batch_id: BATCH.includes(id) ? demoId("batch") : null,
    filename: sample.filename,
    mime: sample.filename.endsWith(".jpg") ? "image/jpeg" : "application/pdf",
    size_bytes: sample.sizeBytes,
    page_count: sample.pageCount,
    sha256: sample.sha256,
    ...documentColumns(x),
    error_count: flags.filter((flag) => flag.severity === "error").length,
    warning_count: flags.filter((flag) => flag.severity === "warning").length,
    reject_reason: outcome?.status === "rejected" ? "not_an_invoice" : null,
    uploaded_by: personId(step.by),
    approved_by: approved ? personId(outcome.by) : null,
    uploaded_at: new Date(step.uploaded),
    extracted_at: readAt,
    approved_at: approved ? new Date(outcome.at) : null,
    exported_at: exported ? exportedAt(exported) : null,
  };
  const extraction: typeof t.extractions.$inferInsert = {
    id: extraction_id,
    document_id,
    model: MODEL,
    ai_mode: "fixture",
    fixture_id: id,
    outcome: "ok",
    stop_reason: "end_turn",
    output: x,
    confidence: x.confidence,
    issues: x.issues,
    input_tokens: usage.input_tokens,
    output_tokens: usage.output_tokens,
    cache_read_tokens: usage.cache_read_input_tokens,
    usage_source: "fixture_estimate",
    est_live_cost_usd: costOf(MODEL, usage)!,
    duration_ms: ms,
    created_at: readAt,
  };
  const event = { document_id, user_id: personId(step.by) };
  const events: (typeof t.auditEvents.$inferInsert)[] = [
    { ...event, action: "upload", note: sample.filename, created_at: new Date(step.uploaded) },
    { ...event, user_id: null, action: "extract", note: "Sample result", created_at: readAt },
    ...(outcome
      ? [
          {
            document_id,
            user_id: personId(outcome.by),
            action: "status" as const,
            field: "status",
            old_value: "needs_review",
            new_value: outcome.status === "rejected" ? "rejected" : "ready",
            note: outcome.status === "rejected" ? "Not an invoice" : null,
            created_at: new Date(outcome.at),
          },
        ]
      : []),
    ...(exported
      ? [
          {
            document_id,
            user_id: personId(exported.by),
            action: "export" as const,
            field: "status",
            old_value: "ready",
            new_value: "exported",
            note: exported.ref,
            created_at: exportedAt(exported),
          },
        ]
      : []),
  ];
  return {
    document,
    extraction,
    lines: rowsOf(document_id, x.line_items),
    taxes: rowsOf(document_id, x.tax_lines),
    flags: flags.map(({ relatedDocumentId, ...flag }, i) => ({
      document_id,
      position: i + 1,
      ...flag,
      related_document_id: relatedDocumentId ?? null,
    })),
    events,
  };
}

async function insertExports(tx: Transaction) {
  for (const file of EXPORTS) {
    const id = demoId(`export ${file.ref}`);
    const created_at = exportedAt(file);
    await tx.insert(t.exports_).values({
      id,
      workspace_id: WORKSPACE,
      ref: file.ref,
      format: file.format,
      document_count: file.samples.length,
      created_by: personId(file.by),
      created_at,
      expires_at: new Date(created_at.getTime() + 30 * 86_400_000),
    });
    await tx
      .insert(t.exportDocuments)
      .values(file.samples.map((sample) => ({ export_id: id, document_id: documentId(sample) })));
  }
}
