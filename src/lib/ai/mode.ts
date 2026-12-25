import type { Env } from "../env.ts";

export type AiMode = "fixture" | "byok" | "live";

/** How the server reads documents. A visitor's own key is a browser matter and never chosen here. */
export function selectMode(
  env: Pick<Env, "AI_MODE" | "ANTHROPIC_API_KEY">,
): Exclude<AiMode, "byok"> {
  return env.AI_MODE ?? (env.ANTHROPIC_API_KEY ? "live" : "fixture");
}
