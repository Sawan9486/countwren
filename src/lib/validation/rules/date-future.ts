import { formatDate } from "../../format/dates.ts";
import { addDays } from "../dates.ts";
import type { Rule } from "../types.ts";

/** Later than tomorrow. Tomorrow is allowed: the supplier may be in a timezone ahead of ours. */
export const dateFuture: Rule = (doc, { today }) => {
  if (doc.issue_date === null || doc.issue_date <= addDays(today, 1)) return [];
  return [
    {
      code: "DATE_FUTURE",
      severity: "error",
      fields: ["issue_date"],
      expected: `by ${addDays(today, 1)}`,
      found: doc.issue_date,
      message: `The issue date ${formatDate(doc.issue_date)} is in the future.`,
    },
  ];
};
