import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { and, eq, notExists, or, sql } from "drizzle-orm";
import { getDb, type Database } from "../db/index.ts";
import { documents, storedFiles } from "../db/schema.ts";
import { getEnv } from "../env.ts";

/** Private files. Nothing here has a public address: the file route is the only way out. */
export interface Storage {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  /** Deleting a file that is already gone is fine. */
  delete(key: string): Promise<void>;
  /** Removes files that no document speaks of, left behind when a server stopped half way. */
  sweep?(): Promise<void>;
}

/** Random, so a key says nothing about the file and can't be guessed. */
export const newKey = () => randomBytes(32).toString("hex");

export function localStorage(folder: string): Storage {
  const pathOf = (key: string) => {
    if (!/^[0-9a-f]{64}$/.test(key)) throw new Error("Not a storage key");
    return join(/* turbopackIgnore: true */ folder, key);
  };
  return {
    async put(key, bytes) {
      const path = pathOf(key);
      await mkdir(folder, { recursive: true, mode: 0o700 });
      await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
    },
    async get(key) {
      const path = pathOf(key);
      try {
        return await readFile(path);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async delete(key) {
      await rm(pathOf(key), { force: true });
    },
  };
}

/** Keeps files beside the documents: no second account, no public address, one thing to protect. */
export function databaseStorage(db: Database): Storage {
  return {
    async put(key, bytes) {
      await db.insert(storedFiles).values({ key, bytes });
    },
    async get(key) {
      const [file] = await db
        .select({ bytes: storedFiles.bytes })
        .from(storedFiles)
        .where(eq(storedFiles.key, key));
      return file?.bytes ?? null;
    },
    async delete(key) {
      await db.delete(storedFiles).where(eq(storedFiles.key, key));
    },
    async sweep() {
      const used = db
        .select({ one: sql`1` })
        .from(documents)
        .where(
          or(
            eq(documents.blob_key, storedFiles.key),
            eq(documents.model_input_blob_key, storedFiles.key),
          ),
        );
      // A file is written a moment before its document, so new ones are left alone.
      await db
        .delete(storedFiles)
        .where(and(sql`${storedFiles.created_at} < now() - interval '1 hour'`, notExists(used)));
    },
  };
}

export function getStorage(): Storage {
  const env = getEnv();
  return env.STORAGE_DRIVER === "local"
    ? localStorage(env.LOCAL_STORAGE_DIR)
    : databaseStorage(getDb());
}
