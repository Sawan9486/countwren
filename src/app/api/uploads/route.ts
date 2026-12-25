import { randomUUID } from "node:crypto";
import { z } from "zod";
import { apiError, withUser } from "@/lib/api";
import { BodyTooLarge, readForm } from "@/lib/files/form";
import { MAX_FILE_SIZE, MAX_FILES, MAX_UPLOAD_BYTES } from "@/lib/files/limits";
import { purgeDue } from "@/lib/files/purge";
import { visitorKey } from "@/lib/limits/ip";
import { acceptUpload, type UploadResult } from "@/lib/uploads";

export const maxDuration = 60;

export const POST = withUser(async (request, user) => {
  await purgeDue();
  const tooMany = () =>
    apiError(
      413,
      "too_large",
      `Add up to ${MAX_FILES} files, one request each, ${MAX_FILE_SIZE} at most.`,
    );
  const noFiles = () => apiError(400, "no_files", "Choose at least one file to add.");
  let form: FormData;
  try {
    form = await readForm(request, MAX_UPLOAD_BYTES);
  } catch (error) {
    return error instanceof BodyTooLarge ? tooMany() : noFiles();
  }
  const files = form.getAll("files").filter((entry) => entry instanceof File);
  if (files.length === 0) return noFiles();
  if (files.length > MAX_FILES) return tooMany();

  // The browser sends one file per request, so it names the batch they belong to.
  const named = z.uuid().safeParse(form.get("batchId"));
  const batchId = named.success ? named.data : randomUUID();
  const hasOwnKey = request.headers.get("x-countwren-byok") === "1";
  const visitor = visitorKey(request.headers);
  const results: UploadResult[] = [];
  // One at a time: a copy inside the same batch is noticed, and memory stays low.
  for (const file of files)
    results.push(await acceptUpload({ user, batchId, hasOwnKey, visitor, file }));
  const added = results.some((result) => result.status === "uploaded");
  return Response.json(
    { batchId, documents: results },
    { status: added ? 201 : 200, headers: { "Cache-Control": "no-store" } },
  );
});
