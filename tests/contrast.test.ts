import { describe, expect, test } from "vitest";
import { contrast as ratio } from "@/lib/contrast";
import { readTokens } from "@/lib/tokens";

const tokens = readTokens();

function contrast(a: string, b: string): number {
  if (!tokens[a] || !tokens[b]) throw new Error(`No token for ${a} or ${b}`);
  return ratio(tokens[a], tokens[b]);
}

describe("text pairs reach 4.5:1", () => {
  test.each([
    ...["ink", "ink-muted", "primary", "error-text"].flatMap((text) => [
      [text, "surface"],
      [text, "canvas"],
    ]),
    ["on-primary", "primary"],
    ["on-primary", "primary-strong"],
    ["rail-text", "primary"],
    ["ink", "lime"],
    ["on-error", "error"],
    ["surface", "on-error"],
    ["error-text", "error-wash"],
    ["warning-text", "warning-wash"],
    ["ink", "warning-wash"],
    ["success-text", "success-wash"],
    ["success-text", "surface"],
    ["primary", "primary-wash"],
    ["ink", "primary-wash"],
    ["ink-muted", "primary-wash"],
  ])("%s on %s", (text, background) => {
    expect(contrast(text!, background!)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("control outlines reach 3:1", () => {
  test.each(
    ["border-input", "error-line", "primary"].flatMap((line) => [
      [line, "surface"],
      [line, "canvas"],
    ]),
  )("%s on %s", (line, background) => {
    expect(contrast(line!, background!)).toBeGreaterThanOrEqual(3);
  });
});

test("a failing value on the document stays visible inside its wash", () => {
  expect(contrast("error-line", "error-wash")).toBeGreaterThanOrEqual(2.8);
});
