import { APIError } from "better-auth/api";
import { getAuth, getSession } from "@/lib/auth";
import { freshenDemo } from "@/lib/demo/use";
import { getEnv } from "@/lib/env";
import { visitorKey } from "@/lib/limits/ip";
import { allowDemoSignIn } from "@/lib/limits/rules";

const goTo = (path: string) =>
  new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });

/**
 * "Open the demo workspace" on the landing page. A plain form without scripts, so it works from
 * the first moment, and it brings a full page load with the app's content policy.
 */
export async function POST(request: Request): Promise<Response> {
  // Another site must not be able to sign somebody in or out of anything.
  const from = request.headers.get("sec-fetch-site");
  if (from && from !== "same-origin") return goTo("/");
  // Whoever is signed in stays who they are, with their uploads.
  const session = await getSession();
  if (session) {
    await freshenDemo(session.user);
    return goTo("/app");
  }
  if (!(await allowDemoSignIn(visitorKey(request.headers)))) return goTo("/login?demo=busy");
  try {
    const { user } = await getAuth().api.signInEmail({
      body: { email: "demo@example.com", password: getEnv().DEMO_PASSWORD },
      headers: request.headers,
    });
    await freshenDemo(user);
  } catch (error) {
    console.error("demo sign-in failed", error instanceof APIError ? error.statusCode : "unknown");
    return goTo("/login?demo=failed");
  }
  return goTo("/app");
}
