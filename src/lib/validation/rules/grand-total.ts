import { dec, discount, lineAmounts, orZero, show, sum, taxOf, within } from "../maths.ts";
import { TOLERANCE } from "../tolerances.ts";
import type { CheckedDocument, Rule } from "../types.ts";

/** What the parts come to, or null when there is nothing to add up. */
export function computedTotal(doc: CheckedDocument) {
  const amounts = lineAmounts(doc);
  const extras = orZero(doc.shipping_total)
    .minus(discount(doc))
    .plus(orZero(doc.rounding_adjustment));
  // Prices include tax: the lines already are the total.
  if (doc.amounts_include_tax) return amounts ? sum(amounts).plus(extras) : null;
  const base = doc.subtotal !== null ? dec(doc.subtotal) : amounts ? sum(amounts) : null;
  return base ? base.plus(extras).plus(taxOf(doc) ?? 0) : null;
}

/** Subtotal, tax, shipping, discount and rounding come to the printed total. */
export const grandTotal: Rule = (doc) => {
  const expected = computedTotal(doc);
  if (!expected || doc.total === null) return [];
  if (within(expected, dec(doc.total), TOLERANCE.amount)) return [];
  const parts = doc.amounts_include_tax
    ? "The lines, with tax included,"
    : [
        doc.subtotal === null ? "Lines" : "Subtotal",
        taxOf(doc) !== null && "+ tax",
        doc.shipping_total !== null && "+ shipping",
        doc.discount_total !== null && "- discount",
        doc.rounding_adjustment !== null && "+ rounding",
      ]
        .filter(Boolean)
        .join(" ");
  return [
    {
      code: "GRAND_TOTAL",
      severity: "error",
      fields: ["total"],
      expected: expected.toFixed(2),
      found: doc.total,
      message: `${parts} ${doc.amounts_include_tax ? "come to" : "="} ${show(expected, doc)}. Printed total ${show(doc.total, doc)}.`,
    },
  ];
};
