import { apiError, withUser } from "@/lib/api";
import { createExport, ExportRequest, listExports } from "@/lib/export/exports";
import { purgeDue } from "@/lib/files/purge";
import { NO_STORE, readJson } from "@/lib/json-route";
import { visitorKey } from "@/lib/limits/ip";
import { allowExport, LIMITS } from "@/lib/limits/rules";

export const POST = withUser(async (request, user) => {
  await purgeDue();
  const sent = ExportRequest.safeParse(await readJson(request, 64 * 1024));
  if (!sent.success)
    return apiError(
      400,
      "bad_request",
      "That couldn't be exported. Reload the page and try again.",
    );
  if (!(await allowExport(visitorKey(request.headers))))
    return apiError(
      429,
      "rate_limited",
      `You've made ${LIMITS.exports} exports today, the demo limit. Come back tomorrow.`,
    );
  const result = await createExport(user, sent.data);
  if (!result.ok) return apiError(result.http, result.code, result.message);
  const { id, ref, count, leftOut } = result;
  return Response.json(
    { exportId: id, ref, count, leftOut, downloadUrl: `/api/exports/${id}` },
    { status: 201, ...NO_STORE },
  );
});

export const GET = withUser(async (_, user) =>
  Response.json({ items: await listExports(user) }, NO_STORE),
);
