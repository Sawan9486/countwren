import { Decimal } from "decimal.js";
import { formatAmount } from "../format/money.ts";
import type { CheckedDocument } from "./types.ts";

export type Amount = string | null;

export const dec = (value: string) => new Decimal(value);
/** For amounts that simply aren't on most documents: shipping, discount, rounding. */
export const orZero = (value: Amount) => new Decimal(value ?? 0);

export function sum(values: readonly string[]): Decimal {
  return values.reduce((total, value) => total.plus(value), new Decimal(0));
}

/** Money is rounded half up to the cent, penny or paisa, as on an invoice. */
export const cents = (value: Decimal) => value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

export function within(a: Decimal, b: Decimal, tolerance: string | Decimal): boolean {
  return a.minus(b).abs().lessThanOrEqualTo(tolerance);
}

/** An amount as it appears in a sentence: grouped for the currency, without the symbol. */
export const show = (value: Decimal | string, doc: Pick<CheckedDocument, "currency">) =>
  formatAmount(typeof value === "string" ? value : value.toFixed(), doc.currency);

/** Amounts of the lines that have one. Null when there are no lines, or any amount is missing. */
export function lineAmounts(doc: CheckedDocument): string[] | null {
  const amounts = doc.line_items.map((line) => line.amount);
  return amounts.length > 0 && amounts.every((amount) => amount !== null) ? amounts : null;
}

/** The printed tax. Receipts often print only the lines, such as CGST and SGST, without their sum. */
export function taxOf(doc: CheckedDocument): Decimal | null {
  if (doc.tax_total !== null) return dec(doc.tax_total);
  const amounts = doc.tax_lines.map((line) => line.amount);
  return amounts.length > 0 && amounts.every((amount) => amount !== null) ? sum(amounts) : null;
}

/** A discount counts as money off, whether it was read as "10.00" or "-10.00". */
export const discount = (doc: CheckedDocument) => orZero(doc.discount_total).abs();
