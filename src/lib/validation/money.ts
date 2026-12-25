import { Decimal } from "decimal.js";

export type ParsedMoney = { ok: true; value: string } | { ok: false; reason: string };

export interface ParseMoneyOptions {
  /** Set to "," only when the document is known to use a decimal comma. */
  decimal?: "." | ",";
  maxDecimals?: number;
}

const SYMBOLS = /^(?:£|\$|€|₹|Rs\.?|GBP|USD|EUR|INR)\s*|\s*(?:GBP|USD|EUR|INR)$/gi;

/**
 * Reads an amount as a person types or pastes it and returns an exact decimal string.
 * Anything that could mean two different amounts is refused, never guessed.
 */
export function parseMoney(input: string, options: ParseMoneyOptions = {}): ParsedMoney {
  const { decimal = ".", maxDecimals = 2 } = options;
  let text = input.normalize("NFKC").trim();
  if (text === "") return { ok: false, reason: "Enter an amount." };

  let negative = false;
  const takeSign = () => {
    if (/^[-−–]/.test(text)) {
      negative = !negative;
      text = text.slice(1).trim();
    }
  };
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1).trim();
  }
  takeSign();
  text = text.replace(SYMBOLS, "").trim();
  takeSign();
  text = text.replace(/\/-$/, "").trim(); // Indian "4,500/-"

  const group = decimal === "." ? "," : ".";
  const [whole = "", fraction, ...rest] = text.split(decimal);
  const wholeOk =
    /^\d+$/.test(whole) ||
    grouped(whole, group, 3) || // 1,234,567
    grouped(whole, group, 2) || // 12,34,567
    (whole === "" && fraction !== undefined);
  if (rest.length > 0 || !wholeOk || (fraction !== undefined && !/^\d+$/.test(fraction))) {
    return { ok: false, reason: `"${input.trim()}" isn't a clear amount. Type it like 1,070.00.` };
  }
  if (fraction !== undefined && fraction.length > maxDecimals) {
    return {
      ok: false,
      reason: `"${input.trim()}" has more than ${maxDecimals} decimal places.`,
    };
  }
  const digits = `${whole.replaceAll(group, "") || "0"}${fraction ? `.${fraction}` : ""}`;
  const value = new Decimal(digits).times(negative ? -1 : 1);
  return {
    ok: true,
    value: value.isZero() ? value.abs().toFixed(2) : value.toFixed(Math.max(2, value.dp())),
  };
}

/** An amount that also fits where amounts are kept: 12 digits before the point, or fewer. */
export function parseAmount(
  input: string,
  { wholeDigits = 12, maxDecimals = 2 } = {},
): ParsedMoney {
  const parsed = parseMoney(input, { maxDecimals });
  if (parsed.ok && new Decimal(parsed.value).abs().gte(new Decimal(10).pow(wholeDigits)))
    return { ok: false, reason: `"${input.trim()}" is too large to be right.` };
  return parsed;
}

/** Groups of `size` digits before a last group of three: 3 is Western, 2 is Indian. */
function grouped(text: string, separator: string, size: 2 | 3): boolean {
  const groups = text.split(separator);
  if (groups.length < 2) return false;
  const last = groups.pop()!;
  const first = groups.shift()!;
  return (
    /^\d{3}$/.test(last) &&
    new RegExp(`^\\d{1,${size}}$`).test(first) &&
    groups.every((part) => new RegExp(`^\\d{${size}}$`).test(part))
  );
}
