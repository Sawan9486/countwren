import { dec, show, sum, within } from "../maths.ts";
import { TOLERANCE } from "../tolerances.ts";
import type { Rule } from "../types.ts";

/** The tax lines add up to the tax total. */
export const taxTotal: Rule = (doc) => {
  const amounts = doc.tax_lines.map((line) => line.amount);
  if (doc.tax_total === null || amounts.length === 0) return [];
  if (!amounts.every((amount) => amount !== null)) return [];
  const expected = sum(amounts);
  if (within(expected, dec(doc.tax_total), TOLERANCE.amount)) return [];
  return [
    {
      code: "TAX_TOTAL",
      severity: "error",
      fields: ["tax_total"],
      expected: expected.toFixed(2),
      found: doc.tax_total,
      message: `The tax lines add up to ${show(expected, doc)}. Printed tax ${show(doc.tax_total, doc)}.`,
    },
  ];
};
