import { and, asc, eq, isNotNull } from "drizzle-orm";
import { beforeAll, beforeEach, expect, test, vi } from "vitest";
import { POST as stillHere } from "@/app/api/active/route";
import { GET as nightly } from "@/app/api/cron/reset-demo/route";
import { GET as getFile } from "@/app/api/documents/[id]/file/route";
import { POST as create } from "@/app/api/exports/route";
import { hashPassword } from "@/lib/auth/password";
import { getDb } from "@/lib/db";
import * as t from "@/lib/db/schema";
import { PEOPLE } from "@/lib/demo/plan";
import { demoId, lockDemo, putBack, resetDemo, seedPeople, WORKSPACE } from "@/lib/demo/seed";
import { demoInUse, freshenDemo } from "@/lib/demo/use";
import { demoSamples } from "../../scripts/demo-samples";
import { APP, from, OWN_KEY, pdf, send, visit, type Visitor } from "./helpers";

const DEMO = { id: demoId("user demo"), workspace_id: WORKSPACE };
const COURIER = demoId("document S03");
const MINUTE = 60_000;
const db = getDb();

beforeAll(async () => {
  const passwordHash = await hashPassword("a-password-for-tests");
  await seedPeople(db, [
    { person: "demo", passwordHash },
    { person: "ruth", passwordHash },
  ]);
});
beforeEach(async () => {
  vi.restoreAllMocks();
  await db.delete(t.exports_);
  await db.delete(t.documents);
  await resetDemo(db, { samples: demoSamples() });
});

const quietFor = (minutes: number) =>
  db
    .update(t.users)
    .set({ updated_at: new Date(Date.now() - minutes * MINUTE) })
    .where(eq(t.users.workspace_id, WORKSPACE));

/** Half fixes the best invoice of the demo, as a visitor would. */
const mess = () =>
  db
    .update(t.documents)
    .set({ subtotal: "1007.00", status: "ready" })
    .where(eq(t.documents.id, COURIER));

const courier = () => db.query.documents.findFirst({ where: eq(t.documents.id, COURIER) });

async function visitDemo(person: "demo" | "ruth" = "demo"): Promise<Visitor> {
  return { id: DEMO.id, workspace: WORKSPACE, ...(await visit(PEOPLE[person].email)) };
}
const request = (who: Visitor) => new Request(`${APP}/api`, { headers: from(who) });

/** Everything in the demo workspace, without what differs between two runs. */
async function everything() {
  const plain = (rows: object[]) =>
    rows
      .map((row) =>
        JSON.stringify(row, (key, value: unknown) => (key === "created_at" ? undefined : value)),
      )
      .map((row) => row.replace(/^\{"id":"[^"]+"/, "{"))
      .sort();
  return {
    documents: await db.select().from(t.documents).orderBy(asc(t.documents.ref)),
    clients: plain(await db.select().from(t.clients).where(eq(t.clients.workspace_id, WORKSPACE))),
    extractions: plain(await db.select().from(t.extractions)),
    lines: plain(await db.select().from(t.lineItems)),
    taxes: plain(await db.select().from(t.taxLines)),
    flags: plain(await db.select().from(t.flags)),
    events: plain(await db.select().from(t.auditEvents)),
    exports: plain(await db.select().from(t.exports_)),
    listed: plain(await db.select().from(t.exportDocuments)),
  };
}

test("after a quiet half hour the next visitor finds the first state, down to the last row", async () => {
  const first = await everything();
  expect(first.documents).toHaveLength(19);
  await mess();
  await db.delete(t.lineItems).where(eq(t.lineItems.document_id, COURIER));
  await db.delete(t.documents).where(eq(t.documents.sample_id, "S17"));
  await quietFor(33);
  await freshenDemo(DEMO);
  expect(await everything()).toEqual(first);
  expect(await demoInUse(db)).toBe(true);
});

test("nobody who is at work loses anything", async () => {
  await mess();
  for (const minutes of [0, 10, 29, 31]) {
    await quietFor(minutes);
    await freshenDemo(DEMO);
    expect((await courier())!.status, `${minutes} minutes`).toBe("ready");
  }
});

test("reading counts as work, for the owner too, and so does a page that is only open", async () => {
  await mess();
  const open = (who: Visitor) =>
    getFile(request(who), { params: Promise.resolve({ id: COURIER }) });
  const say = (who: Visitor) => stillHere(request(who), undefined);
  for (const [person, act] of [
    ["demo", open],
    ["ruth", open],
    ["demo", say],
  ] as const) {
    const who = await visitDemo(person);
    await quietFor(60);
    expect(await demoInUse(db)).toBe(false);
    expect((await act(who)).ok).toBe(true);
    expect(await demoInUse(db)).toBe(true);
    await freshenDemo(DEMO);
    expect((await courier())!.status).toBe("ready");
  }
  // A stranger's request counts for nothing.
  await quietFor(60);
  expect((await stillHere(new Request(`${APP}/api/active`), undefined)).status).toBe(401);
  expect(await demoInUse(db)).toBe(false);
});

test("uploads and exports of other visits stay, with their links to the samples", async () => {
  const other = await visitDemo();
  const { documents } = await send(other, [await pdf(1)], OWN_KEY);
  const { id } = documents[0] as { id: string };
  await db
    .update(t.documents)
    .set({ client_id: demoId("client florist") })
    .where(eq(t.documents.id, id));
  await db.insert(t.flags).values({
    document_id: id,
    position: 1,
    code: "duplicate_number",
    severity: "error",
    fields: ["invoice_number"],
    message: "Seen before",
    related_document_id: COURIER,
  });
  const made = await create(
    new Request(`${APP}/api/exports`, {
      method: "POST",
      headers: { ...from(other), "Content-Type": "application/json" },
      body: JSON.stringify({
        format: "xlsx",
        documentIds: [demoId("document S01")],
        markExported: true,
      }),
    }),
    undefined,
  );
  expect(made.status).toBeLessThan(300);

  await mess();
  await quietFor(40);
  await freshenDemo(DEMO);
  expect((await courier())!.status).toBe("needs_review");
  const upload = await db.query.documents.findFirst({ where: eq(t.documents.id, id) });
  expect(upload).toMatchObject({ client_id: demoId("client florist"), ref: "D-0020" });
  const [flag] = await db.select().from(t.flags).where(eq(t.flags.document_id, id));
  expect(flag!.related_document_id).toBe(COURIER);
  const kept = await db
    .select({ ref: t.exports_.ref, document: t.exportDocuments.document_id })
    .from(t.exports_)
    .innerJoin(t.exportDocuments, eq(t.exportDocuments.export_id, t.exports_.id))
    .where(and(eq(t.exports_.workspace_id, WORKSPACE), isNotNull(t.exports_.private_to)));
  expect(kept).toEqual([{ ref: "EX-0003", document: demoId("document S01") }]);
  expect(await db.$count(t.documents)).toBe(20);
});

test("two people at once: one reset, and nobody sees half of it", async () => {
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  const reader = await visitDemo();
  await mess();
  await quietFor(45);
  let finished = false;
  const opening = Promise.all([freshenDemo(DEMO), freshenDemo(DEMO), freshenDemo(DEMO)]).then(
    () => (finished = true),
  );
  const counts = new Set<number>();
  while (!finished) counts.add(await db.$count(t.documents));
  await opening;
  expect([...counts]).toEqual([19]);
  expect(log.mock.calls.filter(([what]) => what === "demo put back")).toHaveLength(1);
  expect((await courier())!.status).toBe("needs_review");

  // Somebody who comes back while it is being put back waits for the end of it.
  await quietFor(45);
  let answered = false;
  let reading: Promise<unknown> | undefined;
  await db.transaction(async (tx) => {
    await lockDemo(tx);
    reading = getFile(request(reader), { params: Promise.resolve({ id: COURIER }) }).then(
      () => (answered = true),
    );
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(answered).toBe(false);
    await putBack(tx, { samples: demoSamples(), keepUploads: true });
  });
  await reading;
  expect(answered).toBe(true);
});

test("the demo opens when it can't be put back, and nothing is half done", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await mess();
  await quietFor(45);
  // The locks are free, but a row that has to go is held by somebody else for too long.
  await db.transaction(async (tx) => {
    await tx.select().from(t.documents).where(eq(t.documents.id, COURIER)).for("update");
    const started = Date.now();
    await freshenDemo(DEMO);
    expect(Date.now() - started).toBeLessThan(4000);
  });
  expect(log).toHaveBeenCalledWith("demo not put back", expect.any(String));
  expect((await courier())!.status).toBe("ready");
  expect(await db.$count(t.documents)).toBe(19);
});

test("the nightly reset leaves somebody at work alone, and still deletes older uploads", async () => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  const run = () =>
    nightly(new Request(APP, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } }));
  const other = await visitDemo();
  const { documents } = await send(other, [await pdf(1), await pdf(1)], OWN_KEY);
  const ids = documents.map((doc) => (doc as { id: string }).id);
  // Uploaded three hours ago.
  await db
    .update(t.documents)
    .set({ expires_at: new Date(Date.now() + 21 * 60 * MINUTE) })
    .where(eq(t.documents.id, ids[0]!));
  await mess();
  await quietFor(5);
  expect((await run()).status).toBe(204);
  expect((await courier())!.status).toBe("ready");
  expect(await db.$count(t.documents, eq(t.documents.storage, "blob"))).toBe(1);

  await quietFor(45);
  expect((await run()).status).toBe(204);
  expect((await courier())!.status).toBe("needs_review");
  expect(await db.$count(t.documents, eq(t.documents.storage, "blob"))).toBe(0);
});

test("other workspaces are never touched", async () => {
  await mess();
  await quietFor(45);
  await freshenDemo({ id: DEMO.id, workspace_id: demoId("another") });
  expect((await courier())!.status).toBe("ready");
});
