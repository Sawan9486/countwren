import { eq } from "drizzle-orm";
import { requestTemplate } from "@/lib/ai/request";
import { apiError, withUser } from "@/lib/api";
import { getDb } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import { getEnv } from "@/lib/env";
import { todayIn } from "@/lib/validation/dates";

/** What a browser needs to read a document with its visitor's own key. There are no secrets in it. */
export const GET = withUser(async (_request, user) => {
  const env = getEnv();
  if (!env.NEXT_PUBLIC_ALLOW_BYOK) return apiError(404, "not_found", "This isn't switched on.");
  const workspace = await getDb().query.workspaces.findFirst({
    where: eq(workspaces.id, user.workspace_id),
  });
  return Response.json(
    { today: todayIn(workspace!.timezone), template: requestTemplate(env.ANTHROPIC_MODEL) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
});
