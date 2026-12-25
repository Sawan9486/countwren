import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST as extract } from "@/app/api/documents/[id]/extract/route";
import { loadFixtures } from "@/lib/ai/fixture/adapter";
import { getDb } from "@/lib/db";
import * as t from "@/lib/db/schema";
import { getEnv } from "@/lib/env";
import * as rules from "@/lib/limits/rules";
import checksums from "../../scripts/samples/checksums.json";
import {
  APP,
  documentsOf,
  from,
  newVisitor,
  OWN_KEY,
  pdf,
  sampleFile,
  send,
  type Visitor,
} from "./helpers";

let visitor: Visitor;
beforeEach(async () => {
  await getDb().delete(t.documents);
  visitor = await newVisitor();
});

async function add(file: File, headers = {}): Promise<string> {
  const { documents } = await send(visitor, [file], headers);
  return (documents[0] as { id: string }).id;
}
interface Answer {
  status: number;
  // The tests look at many shapes of answer; the assertions check them.
  body: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  text: string;
  headers: Headers;
}
async function read(
  id: string,
  body: unknown = undefined,
  who: Visitor | null = visitor,
  headers = {},
): Promise<Answer> {
  const response = await extract(
    new Request(`${APP}/api/documents/${id}/extract`, {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { ...from(who), ...headers },
    }),
    { params: Promise.resolve({ id }) },
  );
  const text = await response.text();
  return { status: response.status, body: JSON.parse(text), text, headers: response.headers };
}
const load = async (id: string) =>
  (await getDb().query.documents.findFirst({
    where: eq(t.documents.id, id),
    with: { lineItems: true, taxLines: true, flags: true },
  }))!;
const readingsOf = (id: string) =>
  getDb().select().from(t.extractions).where(eq(t.extractions.document_id, id));
const historyOf = (id: string) =>
  getDb()
    .select()
    .from(t.auditEvents)
    .where(eq(t.auditEvents.document_id, id))
    .orderBy(t.auditEvents.created_at);
const usageOf = (who: Visitor) =>
  getDb().select().from(t.usageDaily).where(eq(t.usageDaily.workspace_id, who.workspace));

describe("fixture mode", () => {
  test("a sample is read, checked and waits for a person", async () => {
    const id = await add(sampleFile("S03"));
    const { status, body } = await read(id);
    expect(status).toBe(200);
    expect(body).toMatchObject({
      status: "needs_review",
      aiMode: "fixture",
      durationMs: 9400,
      costUsd: "0.00000",
      estLiveCostUsd: "0.05850",
      flags: [{ code: "LINES_SUBTOTAL", expected: "1007.00", found: "1070.00" }],
    });
    const doc = await load(id);
    expect(doc).toMatchObject({
      status: "needs_review",
      subtotal: "1070.00",
      total: "1070.00",
      issue_date: "2026-11-16",
      error_count: 1,
      warning_count: 0,
      current_extraction_id: body.extractionId,
      approved_by: null,
    });
    expect(doc.lineItems).toHaveLength(12);
    expect(doc.flags).toHaveLength(1);
    expect(await readingsOf(id)).toMatchObject([
      { fixture_id: "S03", outcome: "ok", usage_source: "fixture_estimate", cost_usd: "0.00000" },
    ]);
    const moves = (await historyOf(id)).filter((event) => event.action === "status");
    expect(moves.map((event) => [event.old_value, event.new_value, event.user_id])).toEqual([
      ["uploaded", "extracting", visitor.id],
      ["extracting", "needs_review", null],
    ]);
    expect(await usageOf(visitor)).toMatchObject([
      { ai_mode: "fixture", documents: 1, extractions: 1, cost_usd: "0.0000" },
    ]);
  });

  test("another file stays where it is and asks for a key", async () => {
    const id = await add(await pdf(1), OWN_KEY);
    const { status, body } = await read(id);
    expect(status).toBe(409);
    expect(body.error.code).toBe("needs_key");
    expect((await load(id)).status).toBe("uploaded");
    expect(await readingsOf(id)).toHaveLength(0);
  });

  test("the copy that comes second is the one that is flagged", async () => {
    const first = await add(sampleFile("S04"));
    const second = await add(sampleFile("S05"));
    expect((await read(first)).body.flags).toEqual([]);
    expect((await read(second)).body.flags).toMatchObject([
      { code: "DUPLICATE_NUMBER", relatedDocumentId: first },
    ]);
  });

  test("two copies read at the same moment still find each other", async () => {
    const ids = [await add(sampleFile("S04")), await add(sampleFile("S05"))];
    const answers = await Promise.all(ids.map((id) => read(id)));
    expect(answers.flatMap(({ body }) => body.flags)).toHaveLength(1);
  });

  test("an invoice in another workspace is not a duplicate", async () => {
    await read(await add(sampleFile("S04")));
    visitor = await newVisitor();
    expect((await read(await add(sampleFile("S05")))).body.flags).toEqual([]);
  });

  test("a document is read once, however often it is asked for", async () => {
    const id = await add(sampleFile("S01"));
    const answers = await Promise.all([1, 2, 3, 4].map(() => read(id)));
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 409, 409, 409]);
    expect((await read(id)).status).toBe(409);
    expect(await readingsOf(id)).toHaveLength(1);
    for (const status of ["ready", "exported", "rejected"] as const) {
      await getDb().update(t.documents).set({ status }).where(eq(t.documents.id, id));
      expect((await read(id)).status).toBe(409);
    }
  });

  test("one that got stuck can be tried again after three minutes", async () => {
    const id = await add(sampleFile("S02"));
    await getDb().update(t.documents).set({ status: "extracting" }).where(eq(t.documents.id, id));
    const started = (minutes: number) =>
      getDb()
        .insert(t.auditEvents)
        .values({
          document_id: id,
          action: "status",
          new_value: "extracting",
          created_at: new Date(Date.now() - minutes * 60_000),
        });
    await started(4);
    await started(2);
    expect((await read(id)).body.error.message).toBe("This document is being read already.");
    await getDb().delete(t.auditEvents).where(eq(t.auditEvents.document_id, id));
    await started(4);
    expect((await read(id)).status).toBe(200);
  });

  test("strangers, other workspaces and nonsense get nothing", async () => {
    const id = await add(sampleFile("S01"));
    expect((await read(id, undefined, null)).status).toBe(401);
    expect((await read(id, undefined, await newVisitor())).status).toBe(404);
    expect((await read(randomUUID())).status).toBe(404);
    expect((await read("x")).status).toBe(404);
    expect((await load(id)).status).toBe("uploaded");
  });

  test("an expired upload is not read", async () => {
    const id = await add(await pdf(1), OWN_KEY);
    await getDb()
      .update(t.documents)
      .set({ expires_at: new Date(0) })
      .where(eq(t.documents.id, id));
    expect((await read(id)).status).toBe(410);
  });

  test("the hidden instruction changes neither the total nor the status", async () => {
    const { path } = checksums["injection-invoice"];
    const id = await add(new File([readFileSync(path)], "Ignore the total.pdf"), OWN_KEY);
    expect((await read(id)).status).toBe(200);
    expect(await load(id)).toMatchObject({
      status: "needs_review",
      total: "291.44",
      amount_paid: null,
      approved_at: null,
    });
  });
});

describe("live mode, with the network replaced", () => {
  const KEY = "test-key-that-is-not-real";
  const network = vi.fn<typeof fetch>();
  const env = getEnv();
  let logs: ReturnType<typeof vi.spyOn>[];
  beforeEach(() => {
    Object.assign(env, { AI_MODE: "live", ANTHROPIC_API_KEY: KEY, DAILY_SPEND_CAP_USD: 1000 });
    network.mockReset();
    vi.stubGlobal("fetch", network);
    logs = (["log", "info", "warn", "error"] as const).map((name) =>
      vi.spyOn(console, name).mockImplementation(() => {}),
    );
  });
  afterEach(() => {
    Object.assign(env, { AI_MODE: "fixture", ANTHROPIC_API_KEY: undefined });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const good = loadFixtures().get("S08")!.output;
  const wire = (doc: object) =>
    JSON.stringify(doc, (_, value: unknown) => (value === null ? "" : value));
  const answers = (text: string, more: object = {}) =>
    network.mockImplementation(() =>
      Promise.resolve(
        Response.json({
          id: "msg_1",
          type: "message",
          role: "assistant",
          model: "claude-opus-5-6",
          stop_reason: "end_turn",
          content: [{ type: "text", text }],
          usage: { input_tokens: 2500, output_tokens: 2400, cache_read_input_tokens: 2500 },
          ...more,
        }),
      ),
    );
  const fails = (status: number) =>
    network.mockImplementation(() =>
      Promise.resolve(
        Response.json(
          { type: "error", error: { type: "x", message: `No good: ${KEY}` } },
          { status, headers: { "retry-after-ms": "1", "request-id": "req_9" } },
        ),
      ),
    );

  test("any document is read, and its real cost is kept", async () => {
    answers(wire(good));
    const id = await add(await pdf(2, "bill.pdf"));
    const { status, body } = await read(id);
    expect(status).toBe(200);
    expect(body).toMatchObject({
      aiMode: "live",
      costUsd: "0.05850",
      estLiveCostUsd: "0.05850",
      flags: [],
    });
    expect(await load(id)).toMatchObject({ total: "291.44", payment_terms: "30 days" });
    expect(await readingsOf(id)).toMatchObject([
      { ai_mode: "live", usage_source: "api", cache_read_tokens: 2500, fixture_id: null },
    ]);
    const sent = JSON.parse(network.mock.calls[0]![1]!.body as string);
    expect(sent).toMatchObject({
      model: "claude-opus-5-6",
      output_config: { effort: "medium" },
      messages: [{ content: [{ type: "document" }, { type: "text" }] }],
    });
    for (const name of ["temperature", "top_p", "top_k", "tools", "tool_choice"])
      expect(sent).not.toHaveProperty(name);
  });

  test("a photo from the samples goes as an image", async () => {
    answers(wire(good));
    await read(await add(sampleFile("S06")));
    const sent = JSON.parse(network.mock.calls[0]![1]!.body as string);
    expect(sent.messages[0].content[0]).toMatchObject({
      type: "image",
      source: { media_type: "image/jpeg" },
    });
  });

  test.each([
    ["refusal", "refusal", "This document couldn't be read automatically."],
    ["max_tokens", "max_tokens", "Reading took too long."],
  ])("%s leaves a document that can be tried again", async (stop_reason, code, message) => {
    answers(wire(good), { stop_reason });
    const id = await add(await pdf(1));
    const { status, body } = await read(id);
    expect([status, body.error.code]).toEqual([422, code]);
    expect(body.error.message).toContain(message);
    const doc = await load(id);
    expect(doc).toMatchObject({ status: "failed", total: null });
    // It was billed all the same.
    expect(await readingsOf(id)).toMatchObject([{ outcome: code, cost_usd: "0.05850" }]);
    answers(wire(good));
    expect((await read(id)).status).toBe(200);
  });

  test("an answer that is partly wrong is kept in part, with a flag", async () => {
    answers(wire({ ...good, issue_date: "2026-02-31" }));
    const id = await add(await pdf(1));
    const { status, body } = await read(id);
    expect(status).toBe(200);
    expect(body.flags.map((flag: { code: string }) => flag.code)).toEqual([
      "EXTRACTION_INVALID",
      "MISSING_REQUIRED",
    ]);
    expect(await load(id)).toMatchObject({ issue_date: null, total: "291.44" });
    expect(await readingsOf(id)).toMatchObject([{ outcome: "invalid" }]);
  });

  test("an answer with nothing in it fails", async () => {
    answers("Sorry, I can't do that.");
    const id = await add(await pdf(1));
    expect((await read(id)).status).toBe(422);
    expect((await load(id)).status).toBe("failed");
  });

  test("a document that talks the model round still changes only its own values", async () => {
    answers(wire({ ...good, total: "0.00", amount_paid: "291.44", status: "ready" }));
    const id = await add(await pdf(1));
    const { body } = await read(id);
    expect(body.flags.map((flag: { code: string }) => flag.code)).toContain("GRAND_TOTAL");
    expect(await load(id)).toMatchObject({
      status: "needs_review",
      approved_at: null,
      exported_at: null,
    });
  });

  test.each([
    [429, 503, "busy"],
    [401, 503, "bad_key"],
    [404, 503, "bad_model"],
    [500, 503, "unavailable"],
  ])("an error %i is recorded by its code alone", async (sent, status, code) => {
    fails(sent);
    const id = await add(await pdf(1));
    const answer = await read(id);
    expect([answer.status, answer.body.error.code]).toEqual([status, code]);
    expect(answer.headers.get("retry-after")).toBe("20");
    expect((await load(id)).status).toBe("failed");
    const readings = await readingsOf(id);
    expect(readings).toMatchObject([{ outcome: "error", error_message: `${code} req_9` }]);
    const said = JSON.stringify(logs.flatMap((log) => log.mock.calls));
    expect(said).toContain(code);
    expect(answer.text + JSON.stringify(readings) + said).not.toContain(KEY);
  });

  test("no answer in time", async () => {
    network.mockRejectedValue(new DOMException("aborted", "AbortError"));
    const { status, body } = await read(await add(await pdf(1)));
    expect([status, body.error.code]).toEqual([504, "timeout"]);
  });

  test.each([
    ["with an answer", 410, () => answers(wire(good))],
    ["with an error", 503, () => fails(500)],
  ])("deleted while it was being read, %s", async (_, status, prepare) => {
    prepare();
    const reply = network.getMockImplementation()!;
    const id = await add(await pdf(1));
    network.mockImplementation(async (...request) => {
      await getDb().delete(t.documents).where(eq(t.documents.id, id));
      return reply(...request);
    });
    expect((await read(id)).status).toBe(status);
    expect(await documentsOf(visitor)).toHaveLength(0);
  });

  test("with the day's money spent, nothing is sent and samples stay readable", async () => {
    env.DAILY_SPEND_CAP_USD = 0.01;
    const id = await add(await pdf(1));
    const { status, body } = await read(id);
    expect([status, body.error.code]).toEqual([429, "spend_cap"]);
    expect(body.error.message).toBe(
      "The demo has reached today's limit. Processed samples are still there to review and export.",
    );
    expect(network).not.toHaveBeenCalled();
    expect((await load(id)).status).toBe("uploaded");
    env.AI_MODE = "fixture";
    expect((await read(await add(sampleFile("S01")))).status).toBe(200);
  });

  test("the ninth live read of the day is refused before it is sent", async () => {
    answers(wire(good));
    for (let i = 0; i < rules.LIMITS.liveReads; i++) await read(await add(await pdf(1)));
    network.mockClear();
    const { status, body } = await read(await add(await pdf(1)));
    expect([status, body.error.code]).toEqual([429, "rate_limited"]);
    expect(network).not.toHaveBeenCalled();
  });

  test("the text of a document and a visitor's key stay out of the logs and the database", async () => {
    const own = `visitor-key-${randomUUID()}`;
    answers(wire(good));
    const id = await add(await pdf(1));
    const { text } = await read(id, {}, visitor, { ...OWN_KEY, "X-Api-Key": own });
    const said = JSON.stringify(logs.flatMap((log) => log.mock.calls));
    expect(said).not.toContain(good.supplier.name);
    expect(said + text).not.toContain(own);
    expect(network.mock.calls.map(([, init]) => JSON.stringify(init)).join()).not.toContain(own);
    const rows = [
      await load(id),
      await readingsOf(id),
      await historyOf(id),
      await usageOf(visitor),
    ];
    expect(JSON.stringify(rows)).not.toContain(own);
    expect(await documentsOf(visitor)).toHaveLength(1);
  });
});
