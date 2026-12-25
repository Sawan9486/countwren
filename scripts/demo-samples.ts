import { statSync } from "node:fs";
import type { SeedSample } from "../src/lib/demo/seed.ts";
import checksums from "./samples/checksums.json" with { type: "json" };
import { loadSamples } from "./samples/sample.ts";

/** The 19 samples with the size, page count and hash of the files that are actually bundled. */
export function demoSamples(): SeedSample[] {
  const files: Record<string, { path: string; sha256: string; pages: number }> = checksums;
  return loadSamples().map(({ id, filename, extraction }) => {
    const file = files[id];
    if (!file) throw new Error(`${id} has no file. Run pnpm samples:build first.`);
    return {
      id,
      filename,
      extraction,
      sha256: file.sha256,
      sizeBytes: statSync(/* turbopackIgnore: true */ file.path).size,
      pageCount: file.pages,
    };
  });
}
