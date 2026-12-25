import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fillFirms } from "../../samples/firms.ts";
import type { ExtractionAdapter } from "../adapter.ts";
import { ReadError } from "../errors.ts";
import { ExtractionFixture } from "./schema.ts";

export const FIXTURES = "fixtures/ai/extract";

/** By name, such as "S03". One that doesn't fit its schema stops the app. */
export function loadFixtures(): Map<string, ExtractionFixture> {
  const folder = join(process.cwd(), FIXTURES);
  return new Map(
    readdirSync(folder)
      .filter((name) => name.endsWith(".json"))
      .sort()
      .map((name) => {
        const text = fillFirms(readFileSync(join(folder, name), "utf8"));
        return [name.replace(/\.json$/, ""), ExtractionFixture.parse(JSON.parse(text))];
      }),
  );
}

/** Reads only the samples, from results written in advance. No network, no key, no cost. */
export function fixtureAdapter(delayScale: number): ExtractionAdapter {
  const byFile = new Map(
    [...loadFixtures()].map(([id, fixture]) => [fixture.sha256, { id, fixture }]),
  );
  return {
    mode: "fixture",
    canRead: ({ document }) => byFile.has(document.sha256),
    async extractDocument({ document }) {
      const found = byFile.get(document.sha256);
      if (!found) throw new ReadError("needs_key");
      const { id, fixture } = found;
      // Takes about as long as a live read would, so the queue looks the same in every mode.
      await sleep(fixture.durationMs * delayScale);
      const { model, stopReason, output, usage, durationMs } = fixture;
      return {
        model,
        stopReason,
        output,
        usage,
        attempts: [{ model, usage }],
        durationMs,
        fixtureId: id,
      };
    },
  };
}
