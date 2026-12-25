import { expect, test } from "vitest";
import { selectMode } from "./mode";

// The sixth combination, live without a key, stops the app at the start: see env.test.ts.
test.each([
  [undefined, undefined, "fixture"],
  [undefined, "key", "live"],
  ["fixture", undefined, "fixture"],
  ["fixture", "key", "fixture"],
  ["live", "key", "live"],
] as const)("AI_MODE %s with key %s reads in %s mode", (AI_MODE, ANTHROPIC_API_KEY, mode) => {
  expect(selectMode({ AI_MODE, ANTHROPIC_API_KEY })).toBe(mode);
});
