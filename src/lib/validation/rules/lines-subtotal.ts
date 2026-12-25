import { Decimal } from "decimal.js";
import { dec, lineAmounts, show, sum, within } from "../maths.ts";
import { TOLERANCE } from "../tolerances.ts";
import type { Rule } from "../types.ts";

/** The lines add up to the printed subtotal. */
export const linesSubtotal: Rule = (doc) => {
  const amounts = lineAmounts(doc);
  if (!amounts || doc.subtotal === null) return [];
  const expected = sum(amounts);
  const found = dec(doc.subtotal);
  const tolerance = Decimal.min(
    new Decimal(TOLERANCE.amount).times(amounts.length),
    TOLERANCE.linesMax,
  );
  if (within(expected, found, tolerance)) return [];
  // Prices that include tax can sit above a subtotal printed without it.
  if (
    doc.amounts_include_tax &&
    doc.tax_total !== null &&
    within(expected, found.plus(doc.tax_total), tolerance)
  )
    return [];
  return [
    {
      code: "LINES_SUBTOTAL",
      severity: "error",
      fields: ["subtotal"],
      expected: expected.toFixed(2),
      found: doc.subtotal,
      message: `Sum of lines ${show(expected, doc)}. Printed subtotal ${show(found, doc)}. Difference ${show(found.minus(expected).abs(), doc)}.`,
    },
  ];
};
