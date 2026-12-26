import { readFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { apiError, withUser } from "@/lib/api";
import { getDb } from "@/lib/db";
import { documents } from "@/lib/db/schema";
import { attachment } from "@/lib/files/names";
import { purgeDue } from "@/lib/files/purge";
import { sampleById } from "@/lib/files/samples";
import { MIMES } from "@/lib/files/sniff";
import { visibleTo } from "@/lib/people";
import { getStorage } from "@/lib/files/storage";

const Variant = z.enum(["original", "preview", "model-input"]).default("original");

/** The only way to an uploaded file: for people of its own workspace, and only until it expires. */
export const GET = withUser<{ params: Promise<{ id: string }> }>(
  async (request, user, { params }) => {
    const gone = () => apiError(404, "not_found", "This document isn't here.");
    const id = z.uuid().safeParse((await params).id);
    const variant = Variant.safeParse(
      new URL(request.url).searchParams.get("variant") ?? undefined,
    );
    if (!id.success || !variant.success) return gone();
    const doc = await getDb().query.documents.findFirst({
      where: and(eq(documents.id, id.data), visibleTo(user)),
    });
    if (!doc) return gone();
    if (doc.expires_at && doc.expires_at <= new Date()) {
      await purgeDue();
      return apiError(
        410,
        "expired",
        "Uploaded files are deleted after 24 hours. This one is gone.",
      );
    }

    // Photos also have an upright copy without the camera's hidden data.
    const useCopy = variant.data !== "original" && doc.model_input_blob_key !== null;
    const sample = doc.sample_id ? sampleById(doc.sample_id) : undefined;
    const bytes =
      doc.storage === "blob"
        ? await getStorage().get(useCopy ? doc.model_input_blob_key! : doc.blob_key!)
        : sample
          ? await readFile(/* turbopackIgnore: true */ sample.path)
          : null;
    if (!bytes) return gone();

    const mime = useCopy ? "image/jpeg" : MIMES.find((known) => known === doc.mime);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": mime ?? "application/octet-stream",
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": attachment(doc.filename),
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Cache-Control": "private, no-store",
      },
    });
  },
);
