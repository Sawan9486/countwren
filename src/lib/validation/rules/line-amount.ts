import { cents, dec, show, within } from "../maths.ts";
import { TOLERANCE } from "../tolerances.ts";
import type { Rule } from "../types.ts";

/** Quantity times unit price is the line's amount. */
export const lineAmount: Rule = (doc) =>
  doc.line_items.flatMap((line, i) => {
    if (line.quantity === null || line.unit_price === null || line.amount === null) return [];
    const expected = cents(dec(line.quantity).times(line.unit_price));
    if (within(expected, dec(line.amount), TOLERANCE.amount)) return [];
    return [
      {
        code: "LINE_AMOUNT",
        severity: "error",
        fields: [`line_items.${i}.amount`],
        expected: expected.toFixed(2),
        found: line.amount,
        message: `Line ${i + 1}: ${line.quantity} x ${show(line.unit_price, doc)} is ${show(expected, doc)}. Printed ${show(line.amount, doc)}.`,
      },
    ];
  });
