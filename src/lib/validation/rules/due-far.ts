import { formatDate } from "../../format/dates.ts";
import { daysBetween } from "../dates.ts";
import { TOLERANCE } from "../tolerances.ts";
import type { Rule } from "../types.ts";

export const dueFar: Rule = (doc) => {
  if (doc.issue_date === null || doc.due_date === null) return [];
  const days = daysBetween(doc.issue_date, doc.due_date);
  if (days <= TOLERANCE.dueDays) return [];
  return [
    {
      code: "DUE_FAR",
      severity: "warning",
      fields: ["due_date"],
      expected: `within ${TOLERANCE.dueDays} days`,
      found: doc.due_date,
      message: `Due date ${formatDate(doc.due_date)} is ${days} days after the issue date.`,
    },
  ];
};
