import ExcelJS from "exceljs";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { POST as approve } from "@/app/api/documents/[id]/approve/route";
import { POST as chooseClient } from "@/app/api/documents/[id]/client/route";
import { POST as extract } from "@/app/api/documents/[id]/extract/route";
import { PATCH as edit } from "@/app/api/documents/[id]/route";
import { POST as reopen } from "@/app/api/documents/[id]/reopen/route";
import { GET as download } from "@/app/api/exports/[id]/route";
import { GET as list, POST as create } from "@/app/api/exports/route";
import { getAuth, personOf } from "@/lib/auth";
import { getDb } from "@/lib/db";
import * as t from "@/lib/db/schema";
import { CLIENTS } from "@/lib/demo/plan";
import { historyHref, readFilter, type DocumentFilter } from "@/lib/history/filter";
import { loadHistory, PAGE_SIZE } from "@/lib/history/query";
import type { Person } from "@/lib/people";
import {
  APP,
  from,
  newVisitor,
  OWN_KEY,
  pdf,
  sampleFile,
  send,
  visit,
  type Visitor,
} from "./helpers";

type Route = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
let visitor: Visitor;
let clientId: string;

beforeEach(async () => {
  const db = getDb();
  await db.delete(t.exports_);
  await db.delete(t.documents);
  visitor = await newVisitor();
  clientId = await addClient(visitor);
});

async function addClient(who: Visitor) {
  const { name, country, tax_id, aliases } = CLIENTS.florist;
  const [client] = await getDb()
    .insert(t.clients)
    .values({ workspace_id: who.workspace, name, country, tax_id, aliases })
    .returning();
  return client!.id;
}

async function call(route: Route, id: string, body: unknown = {}, who: Visitor | null = visitor) {
  const response = await route(
    new Request(`${APP}/x/${id}`, {
      method: "POST",
      headers: from(who),
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
  // Many shapes of answer; the assertions check them.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, body: (await response.json()) as any };
}
const make = (body: unknown, who?: Visitor | null) =>
  call((request) => create(request, undefined), "", body, who);
const get = (id: string, who: Visitor | null = visitor) =>
  download(new Request(`${APP}/api/exports/${id}`, { headers: from(who) }), {
    params: Promise.resolve({ id }),
  });
const listed = async (who: Visitor = visitor) =>
  (
    (await (
      await list(new Request(`${APP}/api/exports`, { headers: from(who) }), undefined)
    ).json()) as { items: { ref: string; count: number; available: number }[] }
  ).items;

async function read(id: Parameters<typeof sampleFile>[0], who = visitor) {
  const { documents } = await send(who, [sampleFile(id)]);
  const { id: documentId } = documents[0] as { id: string };
  expect((await call(extract, documentId, {}, who)).status).toBe(200);
  return documentId;
}
async function approved(id: Parameters<typeof sampleFile>[0], who = visitor) {
  const documentId = await read(id, who);
  expect((await call(approve, documentId, { overrideNote: "Checked by hand" }, who)).status).toBe(
    200,
  );
  return documentId;
}
const statusOf = async (id: string) =>
  (await getDb().query.documents.findFirst({ where: eq(t.documents.id, id) }))!.status;
const personFor = async (who: Visitor): Promise<Person> =>
  personOf((await getAuth().api.getSession({ headers: new Headers({ cookie: who.cookie }) }))!);

/** A visitor's own file, read by hand and approved. */
async function ownUpload(who: Visitor, supplier: string) {
  const { documents } = await send(who, [await pdf(1)], OWN_KEY);
  const { id } = documents[0] as { id: string };
  await getDb().update(t.documents).set({ status: "failed" }).where(eq(t.documents.id, id));
  expect(
    (await call(edit as Route, id, { ...TYPED, supplier: { ...NOBODY, name: supplier } }, who))
      .status,
  ).toBe(200);
  expect((await call(approve, id, { overrideNote: "Mine alone" }, who)).status).toBe(200);
  return id;
}
const NOBODY = { name: null, address: null, tax_id: null, country: null };
const TYPED = {
  invoice_number: "SECRET-1",
  issue_date: "2026-11-20",
  currency: "USD",
  total: "12.00",
};

describe("clients", () => {
  test("a reading finds the client by the buyer's name", async () => {
    const id = await read("S03");
    const doc = await getDb().query.documents.findFirst({ where: eq(t.documents.id, id) });
    expect(doc!.client_id).toBe(clientId);
  });

  test("a person can choose, which is written down, and only among their own clients", async () => {
    const id = await read("S03");
    expect((await call(chooseClient, id, { clientId: null })).status).toBe(200);
    expect((await call(chooseClient, id, { clientId })).status).toBe(200);
    const events = await getDb().query.auditEvents.findMany({
      where: eq(t.auditEvents.field, "client"),
      orderBy: (event, { asc }) => asc(event.created_at),
    });
    expect(events.filter((event) => event.document_id === id)).toMatchObject([
      { user_id: visitor.id, old_value: CLIENTS.florist.name, new_value: null },
      { user_id: visitor.id, old_value: null, new_value: CLIENTS.florist.name },
    ]);
    const stranger = await newVisitor();
    const theirs = await addClient(stranger);
    expect((await call(chooseClient, id, { clientId: theirs })).status).toBe(404);
    expect((await call(chooseClient, id, { clientId: theirs }, stranger)).status).toBe(404);
    expect((await call(chooseClient, id, { clientId }, null)).status).toBe(401);
    await call(approve, id, { overrideNote: "Checked by hand" });
    expect((await call(chooseClient, id, { clientId: null })).status).toBe(409);
  });
});

describe("exports", () => {
  test("an Excel file of approved documents, which then count as exported", async () => {
    const [ready, waiting] = [await approved("S01"), await read("S03")];
    const answer = await make({
      format: "xlsx",
      documentIds: [ready, waiting],
      markExported: true,
    });
    expect(answer).toMatchObject({ status: 201, body: { ref: "EX-0001", count: 1, leftOut: 1 } });
    expect(await statusOf(ready)).toBe("exported");
    expect(await statusOf(waiting)).toBe("needs_review");
    const events = await getDb().query.auditEvents.findMany({
      where: eq(t.auditEvents.document_id, ready),
    });
    expect(events).toContainEqual(
      expect.objectContaining({ action: "export", note: "EX-0001", user_id: visitor.id }),
    );
    expect(events).toContainEqual(
      expect.objectContaining({ action: "status", old_value: "ready", new_value: "exported" }),
    );

    const file = await get(answer.body.exportId);
    expect(file.headers.get("content-disposition")).toContain("countwren-EX-0001.xlsx");
    expect(file.headers.get("cache-control")).toBe("private, no-store");
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    const [documents, lines] = book.worksheets as [ExcelJS.Worksheet, ExcelJS.Worksheet];
    const [stored] = await getDb().select().from(t.documents).where(eq(t.documents.id, ready));
    const cell = (key: string) => {
      const keys = (documents.getRow(1).values as string[]).slice(1);
      return documents.getRow(2).getCell(keys.indexOf(key) + 1).value;
    };
    expect(documents.rowCount).toBe(2);
    expect(cell("total")).toBe(Number(stored!.total));
    expect(cell("issue_date")).toEqual(new Date(`${stored!.issue_date}T00:00:00Z`));
    expect(cell("client")).toBe(CLIENTS.florist.name);
    expect(cell("approved_by")).toBe("Test");
    expect(lines.rowCount).toBeGreaterThan(1);
    expect(lines.getCell("A2").value).toBe(stored!.ref);
  });

  test("a formula typed into a document comes out as text, in both formats", async () => {
    const id = await read("S01");
    const line = (description: string) => ({
      description,
      code: null,
      quantity: "1",
      unit_price: "5.00",
      tax_rate: null,
      amount: "5.00",
    });
    await call(edit as Route, id, { line_items: [line("=SUM(A1)"), line("@cmd|' /C calc'!A0")] });
    await call(approve, id, { overrideNote: "Checked by hand" });
    const wanted = { documentIds: [id], markExported: false };
    const csv = await make({ ...wanted, format: "csv_lines" });
    const text = await (await get(csv.body.exportId)).text();
    expect(text).toContain(",'=SUM(A1),");
    expect(text).toContain(",'@cmd|' /C calc'!A0,");
    const xlsx = await make({ ...wanted, format: "xlsx" });
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await (await get(xlsx.body.exportId)).arrayBuffer());
    expect(book.getWorksheet("Line items")!.getCell("C2").value).toBe("'=SUM(A1)");
    // Not marked, so it is still waiting to be exported.
    expect(await statusOf(id)).toBe("ready");
  });

  test("CSV keeps the exact amount of the database", async () => {
    const id = await approved("S03");
    const { body } = await make({
      format: "csv_documents",
      filter: { status: "ready" },
      markExported: true,
    });
    const file = await get(body.exportId);
    expect(file.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    const bytes = new Uint8Array(await file.arrayBuffer());
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const [stored] = await getDb().select().from(t.documents).where(eq(t.documents.id, id));
    expect(new TextDecoder().decode(bytes)).toContain(`,${stored!.subtotal},`);
  });

  test("nothing approved, a wrong request, or nobody signed in: no export", async () => {
    const id = await read("S03");
    const good = { format: "xlsx", documentIds: [id], markExported: true };
    expect(await make(good)).toMatchObject({
      status: 409,
      body: { error: { code: "none_approved" } },
    });
    for (const wrong of [
      { ...good, format: "pdf" },
      { ...good, documentIds: [] },
      { ...good, documentIds: undefined },
      { ...good, filter: {} },
      { ...good, documentIds: undefined, filter: { unknown: "1" } },
    ])
      expect((await make(wrong)).status).toBe(400);
    expect((await make(good, null)).status).toBe(401);
    expect(await listed()).toEqual([]);
  });

  test("another workspace gets neither the list, the file nor the documents", async () => {
    const id = await approved("S01");
    const { body } = await make({ format: "xlsx", documentIds: [id], markExported: true });
    const stranger = await newVisitor();
    expect(await listed(stranger)).toEqual([]);
    expect((await get(body.exportId, stranger)).status).toBe(404);
    expect((await get(body.exportId, null)).status).toBe(401);
    expect((await get("not-an-id")).status).toBe(404);
    const theirs = { format: "xlsx", documentIds: [id], markExported: true };
    expect((await make(theirs, stranger)).status).toBe(409);
  });

  test("a document that was reopened is no longer in the file, and an export ends after 30 days", async () => {
    const [a, b] = [await approved("S01"), await approved("S03")];
    const { body } = await make({
      format: "csv_documents",
      documentIds: [a, b],
      markExported: true,
    });
    await call(reopen, a);
    expect(await listed()).toMatchObject([{ ref: "EX-0001", count: 2, available: 1 }]);
    const text = await (await get(body.exportId)).text();
    expect(text.trim().split("\r\n")).toHaveLength(2);
    await getDb()
      .update(t.exports_)
      .set({ expires_at: new Date(Date.now() - 1000) })
      .where(eq(t.exports_.id, body.exportId));
    expect(await listed()).toEqual([]);
    expect((await get(body.exportId)).status).toBe(404);
  });
});

describe("two visitors of the open demo", () => {
  test("neither sees the other's upload in history, in totals, or in an export", async () => {
    const first = await newVisitor("demo");
    const second: Visitor = { ...first, ...(await visit(first.email)) };
    const shared = await approved("S01", first);
    const mine = await ownUpload(first, "Private Supplier");
    const [me, other] = [await personFor(first), await personFor(second)];

    const seen = await loadHistory(me, {});
    expect(seen.rows.map((row) => row.id).toSorted()).toEqual([shared, mine].toSorted());
    for (const filter of [{}, { q: "SECRET" }, { supplier: "Private Supplier" }]) {
      const theirs = await loadHistory(other, filter as DocumentFilter);
      expect(JSON.stringify(theirs)).not.toMatch(/Private Supplier|SECRET|12\.00"/);
      expect(theirs.rows.map((row) => row.id)).not.toContain(mine);
      expect(theirs.counts.all).toBe("q" in filter || "supplier" in filter ? 0 : 1);
    }
    // Nor can its id be used to turn pages from it.
    expect((await loadHistory(other, {}, mine)).rows).toHaveLength(1);

    const make2 = (body: object, who: Visitor) =>
      make({ format: "csv_documents", markExported: false, ...body }, who);
    const byFirst = await make2({ documentIds: [shared, mine] }, first);
    expect(byFirst.body).toMatchObject({ count: 2, leftOut: 0 });
    expect(await (await get(byFirst.body.exportId, first)).text()).toContain("Private Supplier");
    // The other visitor asks for everything, for the file by its id, and for the document by its id.
    expect(await listed(second)).toEqual([]);
    expect((await get(byFirst.body.exportId, second)).status).toBe(404);
    expect((await make2({ documentIds: [mine] }, second)).status).toBe(409);
    for (const wanted of [{ filter: {} }, { documentIds: [shared, mine] }]) {
      const { body } = await make2(wanted, second);
      expect(body).toMatchObject({ count: 1, leftOut: 0 });
      expect(await (await get(body.exportId, second)).text()).not.toContain("Private Supplier");
    }
    // A deleted upload leaves the first visitor's download too.
    await getDb().delete(t.documents).where(eq(t.documents.id, mine));
    expect(await (await get(byFirst.body.exportId, first)).text()).not.toContain("SECRET-1");
  });
});

describe("history", () => {
  const ids = async (filter: DocumentFilter) =>
    (await loadHistory(await personFor(visitor), filter)).rows.map((row) => row.ref);

  test("each filter narrows the list, and the figures follow", async () => {
    const [s01, s03] = [await approved("S01"), await read("S03")];
    const rows = await getDb().select().from(t.documents);
    const [one, three] = [s01, s03].map((id) => rows.find((row) => row.id === id)!);
    expect(await ids({})).toEqual([three!.ref, one!.ref]);
    expect(await ids({ status: "check" })).toEqual([three!.ref]);
    expect(await ids({ status: "ready" })).toEqual([one!.ref]);
    expect(await ids({ errors: "1" })).toEqual([three!.ref]);
    expect(await ids({ client: clientId })).toHaveLength(2);
    expect(await ids({ client: "none" })).toEqual([]);
    expect(await ids({ supplier: three!.supplier_name! })).toEqual([three!.ref]);
    expect(await ids({ currency: "GBP" })).toEqual([]);
    expect(await ids({ min: three!.total!, max: three!.total! })).toEqual([three!.ref]);
    expect(await ids({ from: one!.issue_date!, to: one!.issue_date! })).toContain(one!.ref);
    const today = new Date().toISOString().slice(0, 10);
    expect(await ids({ by: "received", from: today })).toHaveLength(2);
    expect(await ids({ by: "received", to: "2026-01-01" })).toEqual([]);
    expect(await ids({ q: three!.invoice_number!.toLowerCase() })).toEqual([three!.ref]);
    const [line] = await getDb().select().from(t.lineItems).where(eq(t.lineItems.document_id, s01));
    expect(await ids({ q: line!.description.slice(2, 20) })).toEqual([one!.ref]);
    // Wildcards are letters like any other here.
    expect(await ids({ q: "%" })).toEqual([]);
    expect(await ids({ q: "' or 1=1 --" })).toEqual([]);

    const history = await loadHistory(await personFor(visitor), { status: "ready" });
    expect(history.counts).toEqual({ all: 2, check: 1, ready: 1, exported: 0, rejected: 0 });
    expect(history.totals).toEqual([{ currency: "USD", count: 1, total: one!.total }]);
  });

  test("totals stay within a currency, are exact, and a credit note takes away", async () => {
    const row = (currency: string, total: string, document_type: "invoice" | "credit_note") => ({
      ...blank(),
      currency,
      total,
      document_type,
    });
    await getDb()
      .insert(t.documents)
      .values([
        row("USD", "0.10", "invoice"),
        row("USD", "0.20", "invoice"),
        row("GBP", "100.00", "invoice"),
        row("GBP", "30.00", "credit_note"),
        row("GBP", "-20.00", "credit_note"),
      ]);
    const { totals } = await loadHistory(await personFor(visitor), {});
    expect(totals).toEqual([
      { currency: "GBP", count: 3, total: "50.00" },
      { currency: "USD", count: 2, total: "0.30" },
    ]);
  });

  test("50 to a page, without gaps or repeats even when times are equal", async () => {
    await getDb()
      .insert(t.documents)
      .values(
        Array.from({ length: PAGE_SIZE + 10 }, () => ({
          ...blank(),
          uploaded_at: new Date("2026-11-01T10:00:00Z"),
        })),
      );
    const me = await personFor(visitor);
    const one = await loadHistory(me, {});
    const two = await loadHistory(me, {}, one.next!);
    expect(one.rows).toHaveLength(PAGE_SIZE);
    expect(two.rows).toHaveLength(10);
    expect(two.next).toBeNull();
    expect(new Set([...one.rows, ...two.rows].map((row) => row.id)).size).toBe(PAGE_SIZE + 10);
  });

  let number = 900;
  const blank = () => ({
    workspace_id: visitor.workspace,
    uploaded_by: visitor.id,
    ref: `D-${++number}`,
    filename: "a.pdf",
    mime: "application/pdf",
    size_bytes: 1,
    sha256: `${number}`,
    page_count: 1,
    source: "sample" as const,
    storage: "bundled_sample" as const,
    sample_id: "S01",
    status: "needs_review" as const,
  });
});

test("the address keeps the filters, and nonsense in it is left out", () => {
  const filter: DocumentFilter = {
    status: "ready",
    currency: "USD",
    from: "2026-11-01",
    q: "a & b",
  };
  const url = new URL(historyHref(filter), APP);
  expect(readFilter(Object.fromEntries(url.searchParams))).toEqual(filter);
  expect(
    readFilter({
      status: "all",
      from: "2026-02-31",
      min: "-1",
      q: ["a", "b"],
      client: "x",
      x: "1",
    }),
  ).toEqual({});
});
