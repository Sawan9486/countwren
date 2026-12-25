import { TOLERANCE } from "../tolerances.ts";
import type { Rule } from "../types.ts";

const CONFIDENCE_FIELDS = [
  ["supplier_name", "supplier.name", "supplier name"],
  ["invoice_number", "invoice_number", "invoice number"],
  ["issue_date", "issue_date", "issue date"],
  ["due_date", "due_date", "due date"],
  ["currency", "currency", "currency"],
  ["line_items", "line_items", "line items"],
  ["subtotal", "subtotal", "subtotal"],
  ["tax_total", "tax_total", "tax"],
  ["total", "total", "total"],
] as const;

/** One flag that names every doubtful field, so a poor photo doesn't fill the panel. */
export const lowConfidence: Rule = (doc) => {
  const low = CONFIDENCE_FIELDS.filter(([key]) => doc.confidence[key] < TOLERANCE.confidence);
  if (low.length === 0) return [];
  const names = low.map(([key, , name]) => `${name} (${doc.confidence[key].toFixed(2)})`);
  return [
    {
      code: "LOW_CONFIDENCE",
      severity: "warning",
      fields: low.map(([, field]) => field),
      expected: `${TOLERANCE.confidence.toFixed(2)} or more`,
      found: low.map(([key]) => doc.confidence[key].toFixed(2)).join(", "),
      message: `Low confidence on ${new Intl.ListFormat("en-GB").format(names)}. Check ${low.length === 1 ? "it" : "them"} against the document.`,
    },
  ];
};
