import { z } from "zod";
import { apiError, withUser } from "@/lib/api";
import { exportFile } from "@/lib/export/exports";
import { attachment } from "@/lib/files/names";
import { purgeDue } from "@/lib/files/purge";

export const GET = withUser<{ params: Promise<{ id: string }> }>(async (_, user, { params }) => {
  await purgeDue();
  const id = z.uuid().safeParse((await params).id);
  const file = id.success ? await exportFile(user, id.data) : null;
  if (!file) return apiError(404, "not_found", "This export isn't here.");
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.type,
      "Content-Length": String(file.bytes.byteLength),
      "Content-Disposition": attachment(file.name),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});
