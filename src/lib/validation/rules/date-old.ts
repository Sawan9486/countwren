import { formatDate } from "../../format/dates.ts";
import { addYears } from "../dates.ts";
import { TOLERANCE } from "../tolerances.ts";
import type { Rule } from "../types.ts";

export const dateOld: Rule = (doc, { today }) => {
  const oldest = addYears(today, -TOLERANCE.oldYears);
  if (doc.issue_date === null || doc.issue_date >= oldest) return [];
  return [
    {
      code: "DATE_OLD",
      severity: "warning",
      fields: ["issue_date"],
      expected: `from ${oldest}`,
      found: doc.issue_date,
      message: `The issue date ${formatDate(doc.issue_date)} is more than ${TOLERANCE.oldYears} years ago.`,
    },
  ];
};
