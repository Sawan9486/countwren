import { getAuth, personOf } from "./auth";
import { noteUse } from "./demo/use";
import type { Person } from "./people";

/** The one shape of every error: a code for the app and a sentence for the person. */
export function apiError(status: number, code: string, message: string, headers?: HeadersInit) {
  return Response.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store", ...headers } },
  );
}

/**
 * Wraps a route: a signed-in person or 401, and a plain 500 when something breaks. Only the kind
 * of error is logged, because messages can carry pieces of a document.
 */
export function withUser<Context>(
  handler: (request: Request, user: Person, context: Context) => Promise<Response>,
) {
  return async (request: Request, context: Context): Promise<Response> => {
    try {
      const session = await getAuth().api.getSession({ headers: request.headers });
      if (!session) return apiError(401, "signed_out", "Sign in to do that.");
      await noteUse(session.user);
      return await handler(request, personOf(session), context);
    } catch (error) {
      const { pathname } = new URL(request.url);
      console.error("request failed", pathname, error instanceof Error ? error.name : "unknown");
      return apiError(500, "failed", "Something went wrong on our side. Try again in a minute.");
    }
  };
}
