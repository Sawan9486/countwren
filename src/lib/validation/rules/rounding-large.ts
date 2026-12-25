import { orZero, show } from "../maths.ts";
import { TOLERANCE } from "../tolerances.ts";
import type { Rule } from "../types.ts";

/** Rounding moves a total by less than one unit. More than that hides something. */
export const roundingLarge: Rule = (doc) => {
  const rounding = orZero(doc.rounding_adjustment);
  if (rounding.abs().lessThanOrEqualTo(TOLERANCE.rounding)) return [];
  return [
    {
      code: "ROUNDING_LARGE",
      severity: "warning",
      fields: ["rounding_adjustment"],
      expected: `up to ${TOLERANCE.rounding}`,
      found: doc.rounding_adjustment,
      message: `The rounding of ${show(rounding, doc)} is more than ${TOLERANCE.rounding}. Check what it covers.`,
    },
  ];
};
