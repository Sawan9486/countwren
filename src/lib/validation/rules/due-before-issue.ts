import { formatDate } from "../../format/dates.ts";
import type { Rule } from "../types.ts";

export const dueBeforeIssue: Rule = (doc) => {
  if (doc.issue_date === null || doc.due_date === null || doc.due_date >= doc.issue_date) return [];
  return [
    {
      code: "DUE_BEFORE_ISSUE",
      severity: "error",
      fields: ["due_date", "issue_date"],
      expected: `from ${doc.issue_date}`,
      found: doc.due_date,
      message: `Due date ${formatDate(doc.due_date)} is before the issue date ${formatDate(doc.issue_date)}.`,
    },
  ];
};
