import { dec, show, within } from "../maths.ts";
import { TOLERANCE } from "../tolerances.ts";
import type { Rule } from "../types.ts";

/** The total less what was paid is the amount due. */
export const amountDue: Rule = (doc) => {
  if (doc.total === null || doc.amount_due === null) return [];
  const paid = dec(doc.amount_paid ?? "0");
  const expected = dec(doc.total).minus(paid);
  if (within(expected, dec(doc.amount_due), TOLERANCE.amount)) return [];
  return [
    {
      code: "AMOUNT_DUE",
      severity: "error",
      fields: ["amount_due"],
      expected: expected.toFixed(2),
      found: doc.amount_due,
      message: `Total ${show(doc.total, doc)} less ${show(paid, doc)} paid is ${show(expected, doc)}. Printed amount due ${show(doc.amount_due, doc)}.`,
    },
  ];
};
