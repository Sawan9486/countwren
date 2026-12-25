import { apiError } from "@/lib/api";
import { forScheduler } from "@/lib/cron";
import { getDb } from "@/lib/db";
import { purgeUploads } from "@/lib/files/purge";
import { getStorage } from "@/lib/files/storage";
import { failStuck } from "@/lib/reading/read-document";

export const dynamic = "force-dynamic";

/** Called every hour by the purge-uploads workflow, if GitHub runs it. Nothing depends on that. */
export const GET = forScheduler(async () => {
  const storage = getStorage();
  const { deleted, failed } = await purgeUploads(getDb(), storage);
  await storage.sweep?.();
  await failStuck();
  console.info("purge", { deleted, failed });
  // A failure makes the scheduled job red, so somebody looks.
  return failed > 0
    ? apiError(500, "failed", "Some files could not be deleted.")
    : new Response(null, { status: 204 });
});
