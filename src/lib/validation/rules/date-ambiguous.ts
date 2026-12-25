import { formatShortDate } from "../../format/dates.ts";
import { parseDate } from "../dates.ts";
import type { Rule } from "../types.ts";

/** The reader wasn't sure whether 04/11 is April or November. */
export const dateAmbiguous: Rule = (doc) => {
  if (!doc.issues.some((issue) => issue.code === "ambiguous_date")) return [];
  const printed = doc.date_as_printed;
  const readings = printed ? parseDate(printed) : null;
  const readAs = doc.issue_date
    ? ` Read as ${formatShortDate(doc.issue_date)}${doc.supplier.country ? " from the supplier's country" : ""}.`
    : "";
  const message =
    printed && readings?.kind === "ambiguous"
      ? `${printed} could be ${readings.options.map(formatShortDate).join(" or ")}.${readAs}`
      : `The date${printed ? ` ${printed}` : ""} can be read in more than one way.${readAs}`;
  return [
    {
      code: "DATE_AMBIGUOUS",
      severity: "warning",
      fields: ["issue_date"],
      expected: null,
      found: printed,
      message,
    },
  ];
};
