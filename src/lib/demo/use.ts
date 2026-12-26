import { eq, max, sql } from "drizzle-orm";
import { demoSamples } from "../../../scripts/demo-samples";
import { getDb, type Database, type Transaction } from "../db";
import { users } from "../db/schema";
import { lockDemo, putBack, WORKSPACE } from "./seed";

// All visitors of the demo share one workspace. The next one should find it as it was made, and
// nobody may lose their work to that. So everything a person does is noted on their account, and
// only somebody who opens the demo after a quiet half hour gets it put back first.

const MINUTE = 60_000;
/** The open page and the server each note use once a minute at most, so a note can be two minutes old. */
const QUIET_MS = (30 + 2) * MINUTE;

/** Called for every page and request of a signed-in person. A failure never stops them. */
export async function noteUse(user: { id: string; updatedAt: Date }): Promise<void> {
  if (Date.now() - user.updatedAt.getTime() < MINUTE) return;
  try {
    // While the demo is being put back this waits, so nobody reads a half-finished one.
    await getDb().update(users).set({ updated_at: new Date() }).where(eq(users.id, user.id));
  } catch (error) {
    console.error("use not noted", error instanceof Error ? error.name : "unknown");
  }
}

/** Whether anybody has used the demo workspace in the last half hour, its owner included. */
export async function demoInUse(db: Database | Transaction): Promise<boolean> {
  const [last] = await db
    .select({ at: max(users.updated_at) })
    .from(users)
    .where(eq(users.workspace_id, WORKSPACE));
  return !!last?.at && Date.now() - last.at.getTime() < QUIET_MS;
}

/**
 * For whoever opens the demo, after signing in: puts the samples back if nobody is at work. Of two
 * people at once, the second waits and then finds it done. Uploads stay until their own time is
 * up. The demo opens whatever happens here.
 */
export async function freshenDemo(user: { id: string; workspace_id: string }): Promise<void> {
  if (user.workspace_id !== WORKSPACE) return;
  try {
    const db = getDb();
    if (await demoInUse(db)) return;
    const started = Date.now();
    const done = await db.transaction(async (tx) => {
      // A visitor is waiting, and others may be waiting for the locks.
      await tx.execute(
        sql`select set_config('lock_timeout', '3s', true), set_config('statement_timeout', '3s', true), set_config('idle_in_transaction_session_timeout', '10s', true)`,
      );
      await lockDemo(tx);
      if (await demoInUse(tx)) return false;
      await putBack(tx, { samples: demoSamples(), keepUploads: true });
      await tx.update(users).set({ updated_at: new Date() }).where(eq(users.id, user.id));
      return true;
    });
    if (done) console.info("demo put back", { ms: Date.now() - started });
  } catch (error) {
    console.error("demo not put back", error instanceof Error ? error.name : "unknown");
  }
}
