import { lt } from "drizzle-orm";
import { apiError } from "@/lib/api";
import { forScheduler } from "@/lib/cron";
import { getDb } from "@/lib/db";
import { sessions } from "@/lib/db/schema";
import { resetDemo } from "@/lib/demo/seed";
import { purgeUploads } from "@/lib/files/purge";
import { getStorage } from "@/lib/files/storage";
import { allow } from "@/lib/limits/ratelimit";
import { demoSamples } from "../../../../../scripts/demo-samples";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Called once a day by the host's own schedule (vercel.json). Every upload goes, however old, and
 * the demo workspace is back in its first state.
 */
export const GET = forScheduler(async () => {
  const db = getDb();
  const storage = getStorage();
  const { deleted, failed } = await purgeUploads(db, storage, "all");
  await storage.sweep?.();
  await resetDemo(db, { samples: demoSamples() });
  await db.delete(sessions).where(lt(sessions.expires_at, new Date()));
  // The free counters are taken away when nothing uses them for weeks.
  await allow("daily reset", 10, "1 d");
  console.info("reset", { deleted, failed });
  return failed > 0
    ? apiError(500, "failed", "Some files could not be deleted.")
    : new Response(null, { status: 204 });
});
