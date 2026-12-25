import { expect, test } from "vitest";
import { costOf } from "./pricing";

const usage = (input: number, output: number, read = 2500, write = 0) => ({
  input_tokens: input,
  output_tokens: output,
  cache_read_input_tokens: read,
  cache_creation_input_tokens: write,
});

test("a one-page invoice costs about six cents", () => {
  // 2,500 x 4 + 2,400 x 20 + 2,500 x 0.20, per million
  expect(costOf("claude-opus-5-6", usage(2500, 2400))).toBe("0.05850");
});

test("writing the cache adds to the first read", () => {
  expect(costOf("claude-opus-5-6", usage(0, 0, 0, 2500))).toBe("0.01250");
});

test("no guess for a model without a price", () => {
  expect(costOf("some-other-model", usage(1, 1))).toBeNull();
});
