import { cents, dec, discount, lineAmounts, orZero, show, sum, within } from "../maths.ts";
import { TOLERANCE } from "../tolerances.ts";
import type { CheckedDocument, Rule } from "../types.ts";

/**
 * Each tax line is its rate times the amount it applies to. With prices that include tax, the tax
 * inside a gross amount is gross x rate / (100 + rate).
 */
export const taxBreakdown: Rule = (doc) =>
  doc.tax_lines.flatMap((line, i) => {
    if (line.rate === null || line.amount === null) return [];
    let base = line.taxable_amount;
    let inclusive = false;
    if (base === null && doc.amounts_include_tax && doc.tax_lines.length === 1) {
      base = grossTotal(doc);
      inclusive = true;
    }
    if (base === null) return [];
    const rate = dec(line.rate);
    const expected = cents(
      dec(base)
        .times(rate)
        .div(inclusive ? rate.plus(100) : 100),
    );
    if (within(expected, dec(line.amount), TOLERANCE.amount)) return [];
    return [
      {
        code: "TAX_BREAKDOWN",
        severity: "error",
        fields: [`tax_lines.${i}.amount`, "tax_total"],
        expected: expected.toFixed(2),
        found: line.amount,
        message: `${line.label} ${inclusive ? "in" : "on"} ${show(base, doc)} should be ${show(expected, doc)}. Printed ${show(line.amount, doc)}.`,
      },
    ];
  });

function grossTotal(doc: CheckedDocument): string | null {
  if (doc.total !== null) return doc.total;
  const amounts = lineAmounts(doc);
  return amounts
    ? sum(amounts).minus(discount(doc)).plus(orZero(doc.shipping_total)).toFixed()
    : null;
}
