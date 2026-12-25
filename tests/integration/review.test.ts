import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { POST as extract } from "@/app/api/documents/[id]/extract/route";
import { POST as extractionResult } from "@/app/api/documents/[id]/extraction-result/route";
import { PATCH as edit } from "@/app/api/documents/[id]/route";
import { POST as approve } from "@/app/api/documents/[id]/approve/route";
import { POST as reject } from "@/app/api/documents/[id]/reject/route";
import { POST as reopen } from "@/app/api/documents/[id]/reopen/route";
import { GET as template } from "@/app/api/ai/extraction-template/route";
import { loadFixtures } from "@/lib/ai/fixture/adapter";
import { getDb } from "@/lib/db";
import * as t from "@/lib/db/schema";
import { getEnv } from "@/lib/env";
import { APP, from, newVisitor, OWN_KEY, pdf, sampleFile, send, type Visitor } from "./helpers";

type Route = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;

let visitor: Visitor;
beforeEach(async () => {
  await getDb().delete(t.documents);
  visitor = await newVisitor();
});

async function call(route: Route, id: string, body?: unknown, who: Visitor | null = visitor) {
  const response = await route(
    new Request(`${APP}/api/documents/${id}`, {
      method: route === edit ? "PATCH" : "POST",
      headers: from(who),
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
  // Many shapes of answer; the assertions check them.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, body: (await response.json()) as any };
}
const codes = (body: { flags: { code: string }[] }) => body.flags.map((flag) => flag.code);

async function readSample(id: Parameters<typeof sampleFile>[0]) {
  const { documents } = await send(visitor, [sampleFile(id)]);
  const { id: documentId } = documents[0] as { id: string };
  expect((await call(extract, documentId)).status).toBe(200);
  return documentId;
}
const load = async (id: string) =>
  (await getDb().query.documents.findFirst({
    where: eq(t.documents.id, id),
    with: { lineItems: { orderBy: (line, { asc }) => asc(line.position) }, flags: true },
  }))!;
const historyOf = async (id: string, action: "edit" | "status") =>
  (
    await getDb()
      .select()
      .from(t.auditEvents)
      .where(eq(t.auditEvents.document_id, id))
      .orderBy(t.auditEvents.created_at)
  ).filter((event) => event.action === action);

describe("editing", () => {
  test("one fixed figure is saved exactly, written down, and checked at once", async () => {
    const id = await readSample("S03");
    const first = await call(edit, id, { subtotal: "1007.00" });
    // The lines add up now, and the printed total no longer does: the app says so.
    expect(codes(first.body)).toEqual(["GRAND_TOTAL"]);
    // Its amount due is the old total too, so fixing the total shows the last wrong figure.
    expect(codes((await call(edit, id, { total: "1007.00" })).body)).toEqual(["AMOUNT_DUE"]);
    const last = await call(edit, id, { amount_due: "1007.00" });
    expect(last).toMatchObject({ status: 200, body: { status: "needs_review", flags: [] } });
    expect(await load(id)).toMatchObject({ subtotal: "1007.00", total: "1007.00", error_count: 0 });
    expect(await historyOf(id, "edit")).toMatchObject([
      { field: "subtotal", old_value: "1070.00", new_value: "1007.00", user_id: visitor.id },
      { field: "total", old_value: "1070.00", new_value: "1007.00" },
      { field: "amount_due", old_value: "1070.00", new_value: "1007.00" },
    ]);
  });

  test("lines can be changed, added and removed, and saving the same again writes nothing", async () => {
    const id = await readSample("S03");
    const lines = (await load(id)).lineItems.map((line) => ({
      description: line.description,
      code: line.code,
      quantity: line.quantity,
      unit_price: line.unit_price,
      tax_rate: line.tax_rate,
      amount: line.amount,
    }));
    const added = [
      ...lines,
      { ...lines[0]!, description: "Late fee", quantity: "1", unit_price: "63", amount: "63.00" },
    ];
    expect((await call(edit, id, { line_items: added })).body.flags).toEqual([]);
    expect((await load(id)).lineItems).toHaveLength(13);
    const before = (await historyOf(id, "edit")).length;
    await call(edit, id, { line_items: added });
    expect(await historyOf(id, "edit")).toHaveLength(before);
    const wrong = added.map((line, i) => (i === 0 ? { ...line, amount: "1.00" } : line));
    const { body } = await call(edit, id, { line_items: wrong });
    expect(codes(body)).toEqual(["LINE_AMOUNT", "LINES_SUBTOTAL"]);
    expect(body.flags[0].message).toBe("Line 1: 14 x 9.50 is 133.00. Printed 1.00.");
  });

  test("a value typed by a person is no longer a doubtful reading", async () => {
    const id = await readSample("S11");
    expect((await load(id)).flags.map((flag) => flag.code)).toContain("LOW_CONFIDENCE");
    const { flags } = await load(id);
    const doubtful = flags.find((flag) => flag.code === "LOW_CONFIDENCE")!.fields;
    const now = await load(id);
    const typed: Record<string, unknown> = {
      invoice_number: "R-1",
      issue_date: "2026-11-13",
      due_date: "2026-11-14",
      subtotal: "1.00",
      tax_total: "1.00",
      total: "1.00",
      currency: "USD",
      supplier: { name: "Someone", address: null, tax_id: null, country: "GB" },
      line_items: [],
    };
    const patch = Object.fromEntries(
      doubtful.map((field) => [field.split(".")[0], typed[field.split(".")[0]!]]),
    );
    const { body } = await call(edit, id, patch);
    expect(codes(body)).not.toContain("LOW_CONFIDENCE");
    expect(now.status).toBe("needs_review");
  });

  test("bad values, other people's documents and signed-out visitors change nothing", async () => {
    const id = await readSample("S03");
    expect((await call(edit, id, { total: 1007 })).status).toBe(400);
    expect((await call(edit, id, { status: "ready" })).status).toBe(400);
    expect((await call(edit, id, { total: "1.00" }, await newVisitor())).status).toBe(404);
    expect((await call(edit, id, { total: "1.00" }, null)).status).toBe(401);
    expect(await load(id)).toMatchObject({ total: "1070.00", status: "needs_review" });
    expect(await historyOf(id, "edit")).toEqual([]);
  });

  test("a document that couldn't be read is filled in by hand", async () => {
    const id = await readSample("S08");
    await getDb().update(t.documents).set({ status: "failed" }).where(eq(t.documents.id, id));
    expect((await call(edit, id, {})).body.status).toBe("needs_review");
    expect((await historyOf(id, "status")).at(-1)).toMatchObject({
      old_value: "failed",
      new_value: "needs_review",
      note: "By hand",
    });
  });
});

describe("deciding", () => {
  test("a clean document is approved, reopened, rejected and restored, all written down", async () => {
    const id = await readSample("S08");
    expect((await call(approve, id, {})).body.status).toBe("ready");
    expect(await load(id)).toMatchObject({ approved_by: visitor.id, override_note: null });
    expect((await call(reopen, id)).body.status).toBe("needs_review");
    expect(await load(id)).toMatchObject({ approved_by: null, approved_at: null });
    expect((await call(reject, id, { reason: "not_needed", note: "Old" })).status).toBe(200);
    expect(await load(id)).toMatchObject({ status: "rejected", reject_reason: "not_needed" });
    expect((await call(reopen, id)).status).toBe(200);
    expect(
      (await historyOf(id, "status")).map(
        ({ old_value, new_value }) => `${old_value} ${new_value}`,
      ),
    ).toEqual([
      "uploaded extracting",
      "extracting needs_review",
      "needs_review ready",
      "ready needs_review",
      "needs_review rejected",
      "rejected needs_review",
    ]);
  });

  test("with errors left, approving needs a note", async () => {
    const id = await readSample("S03");
    expect(await call(approve, id, {})).toMatchObject({
      status: 409,
      body: { error: { code: "has_errors" } },
    });
    expect((await call(approve, id, { overrideNote: "ok" })).status).toBe(400);
    const note = "Supplier confirmed the typo by email";
    expect((await call(approve, id, { overrideNote: note })).status).toBe(200);
    expect(await load(id)).toMatchObject({ status: "ready", override_note: note });
    expect((await historyOf(id, "status")).at(-1)).toMatchObject({ note });
  });

  const STATUSES = t.documentStatus.enumValues;
  test.each(STATUSES)("from %s, only the moves in the table are allowed", async (status) => {
    const id = await readSample("S08");
    const put = () => getDb().update(t.documents).set({ status }).where(eq(t.documents.id, id));
    const allowed = {
      edit: ["needs_review", "failed"],
      approve: ["needs_review"],
      reject: ["needs_review"],
      reopen: ["ready", "exported", "rejected"],
    };
    const answers = [
      ["edit", edit, { total: "1.00" }],
      ["approve", approve, { overrideNote: "Fine by me" }],
      ["reject", reject, { reason: "other" }],
      ["reopen", reopen, {}],
    ] as const;
    for (const [name, route, body] of answers) {
      await put();
      const answer = await call(route, id, body);
      expect(answer.status, name).toBe(allowed[name].includes(status) ? 200 : 409);
      if (answer.status === 409) expect((await load(id)).status, name).toBe(status);
    }
  });

  test("two approvals at once: one wins, one is told", async () => {
    const id = await readSample("S08");
    const answers = await Promise.all([call(approve, id, {}), call(approve, id, {})]);
    expect(answers.map((answer) => answer.status).toSorted()).toEqual([200, 409]);
  });

  test("rejecting the copy clears the other document's flag", async () => {
    const first = await readSample("S04");
    const copy = await readSample("S05");
    expect((await load(copy)).flags.map((flag) => flag.code)).toContain("DUPLICATE_NUMBER");
    await call(reject, first, { reason: "duplicate" });
    expect((await load(copy)).flags.map((flag) => flag.code)).not.toContain("DUPLICATE_NUMBER");
  });
});

describe("a visitor's own key", () => {
  const output = JSON.stringify(loadFixtures().get("S03")!.output);
  const usage = {
    input_tokens: 2500,
    output_tokens: 2400,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
  };
  const result = {
    model: "claude-opus-5-6",
    stopReason: "end_turn",
    output,
    usage,
    attempts: [],
    durationMs: 9000,
  };
  const upload = async () => {
    const { documents } = await send(visitor, [await pdf(1)], OWN_KEY);
    return (documents[0] as { id: string }).id;
  };

  test("the browser's reading gets the same checks, and costs us nothing", async () => {
    const id = await upload();
    const { status, body } = await call(extractionResult, id, result);
    expect(status).toBe(200);
    expect(body).toMatchObject({
      status: "needs_review",
      aiMode: "byok",
      costUsd: "0.00000",
      estLiveCostUsd: "0.05800",
    });
    expect(codes(body)).toEqual(["LINES_SUBTOTAL"]);
    expect((await call(extractionResult, id, result)).status).toBe(409);
  });

  test("an answer that isn't an invoice, is cut off or is odd never gets around the checks", async () => {
    for (const [change, http, state] of [
      [{ output: "{}" }, 422, "failed"],
      [{ output: "<script>" }, 422, "failed"],
      [{ stopReason: "refusal" }, 422, "failed"],
      [{ stopReason: "max_tokens" }, 422, "failed"],
      [{ usage: { ...usage, input_tokens: -1 } }, 400, "uploaded"],
      [{ apiKey: "x" }, 400, "uploaded"],
      [{ output: "x".repeat(1024 * 1024) }, 400, "uploaded"],
    ] as const) {
      const id = await upload();
      expect((await call(extractionResult, id, { ...result, ...change })).status).toBe(http);
      expect((await load(id)).status).toBe(state);
    }
  });

  test("not for samples, for other people's documents, or when it is switched off", async () => {
    const { documents } = await send(visitor, [sampleFile("S08")]);
    const { id: sampleId } = documents[0] as { id: string };
    expect((await call(extractionResult, sampleId, result)).status).toBe(404);
    const id = await upload();
    expect((await call(extractionResult, id, result, await newVisitor())).status).toBe(404);
    const env = getEnv();
    env.NEXT_PUBLIC_ALLOW_BYOK = false;
    try {
      expect((await call(extractionResult, id, result)).status).toBe(404);
      const answer = await template(
        new Request(`${APP}/api/ai/extraction-template`, { headers: from(visitor) }),
        undefined,
      );
      expect(answer.status).toBe(404);
    } finally {
      env.NEXT_PUBLIC_ALLOW_BYOK = true;
    }
    expect((await load(id)).status).toBe("uploaded");
  });
});
