import { z } from "zod";
import { apiError, withUser } from "./api";
import type { Person } from "./people";

type Failure = { ok: false; http: number; code: string; message: string };
export const NO_STORE = { headers: { "Cache-Control": "no-store" } };

/** Reads a JSON body up to a limit. Undefined when it is too long or isn't JSON. */
export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) return undefined;
  const text = await request.text();
  if (text.length > maxBytes) return undefined;
  if (text === "") return {};
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** A route that changes one document: checks the address and the body, then does the work. */
export function documentRoute<Schema extends z.ZodType, Done extends { ok: true }>(
  body: Schema,
  work: (
    user: Person,
    id: string,
    body: z.infer<Schema>,
    request: Request,
  ) => Promise<Done | Failure>,
  maxBytes = 512 * 1024,
) {
  return withUser<{ params: Promise<{ id: string }> }>(async (request, user, { params }) => {
    const id = z.uuid().safeParse((await params).id);
    if (!id.success) return apiError(404, "not_found", "This document isn't here.");
    const sent = body.safeParse(await readJson(request, maxBytes));
    if (!sent.success)
      return apiError(
        400,
        "bad_request",
        "That couldn't be saved. Check the values and try again.",
      );
    const result = await work(user, id.data, sent.data, request);
    if (!result.ok) return apiError(result.http, result.code, result.message);
    return Response.json({ ...result, ok: undefined }, NO_STORE);
  });
}
