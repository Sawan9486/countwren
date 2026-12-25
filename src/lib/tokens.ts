import { readFileSync } from "node:fs";
import { join } from "node:path";
import { contrast } from "./contrast";

export function readTokens(): Record<string, string> {
  const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");
  return Object.fromEntries(
    [...css.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((match) => [match[1]!, match[2]!]),
  );
}

/** Every colour with its measured contrast, straight from the stylesheet. Server only. */
export function readColourTokens() {
  const tokens = readTokens();
  return Object.entries(tokens).map(([name, value]) => ({
    name,
    value,
    onSurface: contrast(value, tokens.surface!).toFixed(1),
    onCanvas: contrast(value, tokens.canvas!).toFixed(1),
  }));
}
