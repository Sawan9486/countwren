import { getEnv } from "../env.ts";
import type { ExtractionAdapter } from "./adapter.ts";
import { createClient } from "./client.ts";
import { fixtureAdapter } from "./fixture/adapter.ts";
import { liveAdapter } from "./live/adapter.ts";
import { selectMode } from "./mode.ts";

const cached = new Map<string, ExtractionAdapter>();

/** The adapter this server uses. Which one it is, is logged once. */
export function getAdapter(): ExtractionAdapter {
  const env = getEnv();
  const mode = selectMode(env);
  let adapter = cached.get(mode);
  if (!adapter) {
    adapter =
      mode === "live"
        ? liveAdapter(createClient(env.ANTHROPIC_API_KEY!), env.ANTHROPIC_MODEL)
        : fixtureAdapter(env.FIXTURE_DELAY_SCALE);
    cached.set(mode, adapter);
    console.info("reading mode", mode);
  }
  return adapter;
}
