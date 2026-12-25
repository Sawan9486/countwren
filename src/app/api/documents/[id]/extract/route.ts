import { z } from "zod";
import { apiError, withUser } from "@/lib/api";
import { visitorKey } from "@/lib/limits/ip";
import { readDocument } from "@/lib/reading/read-document";

/** A little longer than the longest a reading may take. */
export const maxDuration = 120;

export const POST = withUser<{ params: Promise<{ id: string }> }>(
  async (request, user, { params }) => {
    const id = z.uuid().safeParse((await params).id);
    if (!id.success) return apiError(404, "not_found", "This document isn't here.");
    const result = await readDocument({
      user,
      documentId: id.data,
      visitor: visitorKey(request.headers),
    });
    if (!result.ok)
      return apiError(
        result.http,
        result.code,
        result.message,
        result.retryAfter ? { "Retry-After": String(result.retryAfter) } : undefined,
      );
    return Response.json(
      { ...result, ok: undefined },
      { headers: { "Cache-Control": "no-store" } },
    );
  },
);
