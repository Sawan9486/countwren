import { Decimal } from "decimal.js";

/**
 * USD per million tokens, from the pricing page. Checked 25 December 2026: check again before
 * quoting a cost. The others are models that can answer when the first one declines.
 */
const PRICES: Record<
  string,
  { input: string; output: string; cacheWrite: string; cacheRead: string }
> = {
  "claude-opus-5-6": { input: "4", output: "20", cacheWrite: "5", cacheRead: "0.20" },
  "claude-opus-5-5": { input: "4", output: "20", cacheWrite: "5", cacheRead: "0.20" },
  "claude-opus-5": { input: "5", output: "25", cacheWrite: "6.25", cacheRead: "0.50" },
  "claude-opus-4-8": { input: "5", output: "25", cacheWrite: "6.25", cacheRead: "0.50" },
};
const DEAREST = "claude-opus-5";

export interface Usage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number;
  cache_creation_input_tokens: number;
}

/** Cost of one read in USD, as an exact string. Null for a model without a known price. */
export function costOf(model: string, usage: Usage): string | null {
  const price = PRICES[model];
  if (!price) return null;
  return new Decimal(usage.input_tokens)
    .times(price.input)
    .plus(new Decimal(usage.output_tokens).times(price.output))
    .plus(new Decimal(usage.cache_creation_input_tokens).times(price.cacheWrite))
    .plus(new Decimal(usage.cache_read_input_tokens).times(price.cacheRead))
    .div(1_000_000)
    .toFixed(5);
}

/**
 * What a reading was billed, in USD: every attempt at the price of its own model. A model without
 * a known price counts as the dearest one, so the daily limit is never too generous.
 */
export function billed(attempts: { model: string; usage: Usage }[]): string {
  return attempts
    .reduce(
      (sum, { model, usage }) => sum.plus(costOf(model, usage) ?? costOf(DEAREST, usage)!),
      new Decimal(0),
    )
    .toFixed(5);
}
