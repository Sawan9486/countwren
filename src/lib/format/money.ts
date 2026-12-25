import { Decimal } from "decimal.js";

const LOCALES: Record<string, string> = { GBP: "en-GB", USD: "en-US", INR: "en-IN" };

function formatter(currency: string | null, options: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(LOCALES[currency ?? ""] ?? "en-GB", options);
}

/** Intl formats decimal strings exactly, so an amount never passes through a float. */
function exact(value: string): Intl.StringNumericLiteral {
  return new Decimal(value).toFixed() as Intl.StringNumericLiteral;
}

/** "122168.00" in INR gives "₹1,22,168.00". */
export function formatMoney(value: string, currency: string | null): string {
  if (!currency) return formatAmount(value, null);
  return formatter(currency, {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
  }).format(exact(value));
}

/** The same digits without the symbol, for table columns. */
export function formatAmount(value: string, currency: string | null): string {
  return formatter(currency, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    exact(value),
  );
}

/** Quantities and rates: no padding, up to four decimals. */
export function formatQuantity(value: string, currency: string | null = null): string {
  return formatter(currency, { maximumFractionDigits: 4 }).format(exact(value));
}
