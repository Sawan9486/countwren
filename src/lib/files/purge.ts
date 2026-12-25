import { and, eq, lte } from "drizzle-orm";
import { getDb, type Database } from "../db/index.ts";
import { documents } from "../db/schema.ts";
import { getStorage, type Storage } from "./storage.ts";

type Stored = Pick<typeof documents.$inferSelect, "id" | "blob_key" | "model_input_blob_key">;

/** Files first: if deleting one fails, the row stays and the next run tries again. */
export async function deleteStored(db: Database, storage: Storage, doc: Stored): Promise<void> {
  for (const key of [doc.blob_key, doc.model_input_blob_key]) if (key) await storage.delete(key);
  await db.delete(documents).where(eq(documents.id, doc.id));
}

/**
 * Deletes uploads past their time, or every one of them, with their documents. Bundled samples are
 * never touched.
 */
export async function purgeUploads(
  db: Database,
  storage: Storage,
  which: Date | "all" = new Date(),
): Promise<{ deleted: number; failed: number }> {
  const expired = await db
    .select({
      id: documents.id,
      blob_key: documents.blob_key,
      model_input_blob_key: documents.model_input_blob_key,
    })
    .from(documents)
    .where(
      and(
        eq(documents.storage, "blob"),
        which === "all" ? undefined : lte(documents.expires_at, which),
      ),
    );
  let failed = 0;
  for (const doc of expired)
    try {
      await deleteStored(db, storage, doc);
    } catch (error) {
      failed++;
      console.error("purge failed", doc.id, error instanceof Error ? error.name : "unknown");
    }
  return { deleted: expired.length - failed, failed };
}

/**
 * Whenever somebody opens a page or a file, whatever is past its time goes first. So nothing past
 * 24 hours is ever shown, also when no schedule has run. A failure never stops the page.
 */
export async function purgeDue(): Promise<void> {
  try {
    await purgeUploads(getDb(), getStorage());
  } catch (error) {
    console.error("purge failed", error instanceof Error ? error.name : "unknown");
  }
}
