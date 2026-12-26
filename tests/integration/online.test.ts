import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { GET as purge } from "@/app/api/cron/purge-uploads/route";
import { GET as reset } from "@/app/api/cron/reset-demo/route";
import { GET as getFile } from "@/app/api/documents/[id]/file/route";
import { getDb } from "@/lib/db";
import * as t from "@/lib/db/schema";
import { demoId, seedPeople } from "@/lib/demo/seed";
import { getEnv } from "@/lib/env";
import { databaseStorage, newKey } from "@/lib/files/storage";
import { APP, documentsOf, from, newVisitor, OWN_KEY, pdf, send } from "./helpers";

// What only the online app does: files in the database, and the daily reset.
beforeEach(async () => {
  const db = getDb();
  await db.delete(t.exports_);
  await db.delete(t.documents);
  await db.delete(t.storedFiles);
});

const scheduled = (route: typeof reset, secret = process.env.CRON_SECRET) =>
  route(new Request(`${APP}/api/cron`, { headers: { Authorization: `Bearer ${secret}` } }));
const filesLeft = () => getDb().$count(t.storedFiles);

test("the database keeps a file byte for byte, once, until it is deleted", async () => {
  const storage = databaseStorage(getDb());
  const [key, bytes] = [newKey(), new Uint8Array(randomBytes(200_000))];
  await storage.put(key, bytes);
  expect(Buffer.from((await storage.get(key))!)).toEqual(Buffer.from(bytes));
  await expect(storage.put(key, new Uint8Array(1))).rejects.toThrow();
  await storage.delete(key);
  await storage.delete(key);
  expect(await storage.get(key)).toBeNull();
});

test("an upload lives in the database, comes back to its owner only, and goes in time", async () => {
  const env = getEnv();
  env.STORAGE_DRIVER = "database";
  try {
    const visitor = await newVisitor();
    const file = await pdf(1);
    const { documents } = await send(visitor, [file], OWN_KEY);
    const { id } = documents[0] as { id: string };
    const open = (who: typeof visitor) =>
      getFile(new Request(`${APP}/api/documents/${id}/file`, { headers: from(who) }), {
        params: Promise.resolve({ id }),
      });
    const answer = await open(visitor);
    expect(Buffer.from(await answer.arrayBuffer())).toEqual(Buffer.from(await file.arrayBuffer()));
    expect((await open(await newVisitor())).status).toBe(404);

    // One file nobody speaks of any more, and one that is just arriving.
    const orphan = { key: newKey(), bytes: new Uint8Array(3) };
    const hourAgo = new Date(Date.now() - 2 * 3_600_000);
    await getDb()
      .insert(t.storedFiles)
      .values({ ...orphan, created_at: hourAgo });
    await getDb()
      .insert(t.storedFiles)
      .values({ ...orphan, key: newKey() });
    await getDb()
      .update(t.storedFiles)
      .set({ created_at: hourAgo })
      .where(eq(t.storedFiles.key, (await documentsOf(visitor))[0]!.blob_key!));
    expect((await scheduled(purge)).status).toBe(204);
    expect(await filesLeft()).toBe(2);

    await getDb()
      .update(t.documents)
      .set({ expires_at: new Date(Date.now() - 1000) });
    expect((await open(visitor)).status).toBe(410);
    expect(await filesLeft()).toBe(1);
    expect(await documentsOf(visitor)).toEqual([]);
  } finally {
    env.STORAGE_DRIVER = "local";
  }
});

test("the daily reset puts the demo back and deletes every upload, for the schedule only", async () => {
  await seedPeople(getDb(), []);
  const visitor = await newVisitor();
  await send(visitor, [await pdf(1)], OWN_KEY);
  expect((await scheduled(reset, "wrong")).status).toBe(401);
  expect(await documentsOf(visitor)).toHaveLength(1);

  // The seed has only just made these people. Nobody has been here for an hour.
  await getDb()
    .update(t.users)
    .set({ updated_at: new Date(Date.now() - 3_600_000) })
    .where(eq(t.users.workspace_id, demoId("workspace")));
  for (let time = 0; time < 2; time++) {
    expect((await scheduled(reset)).status).toBe(204);
    expect(await documentsOf(visitor)).toEqual([]);
    const demo = eq(t.documents.workspace_id, demoId("workspace"));
    expect(await getDb().$count(t.documents, demo)).toBe(19);
    expect(await getDb().$count(t.exports_)).toBe(2);
    // Undo something, to see it come back.
    await getDb().update(t.documents).set({ status: "rejected" }).where(demo);
  }
});
