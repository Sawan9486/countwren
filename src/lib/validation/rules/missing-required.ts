import type { CheckedDocument, Rule } from "../types.ts";

const REQUIRED = [
  { field: "supplier.name", name: "supplier name", get: (d: CheckedDocument) => d.supplier.name },
  { field: "currency", name: "currency", get: (d: CheckedDocument) => d.currency },
  { field: "total", name: "total", get: (d: CheckedDocument) => d.total },
  { field: "issue_date", name: "issue date", get: (d: CheckedDocument) => d.issue_date },
];

export const missingRequired: Rule = (doc) => {
  if (doc.document_type === "other") return [];
  const missing = REQUIRED.filter(({ get }) => !get(doc)?.trim());
  if (missing.length === 0) return [];
  return [
    {
      code: "MISSING_REQUIRED",
      severity: "error",
      fields: missing.map(({ field }) => field),
      expected: null,
      found: null,
      message: `Missing: ${missing.map(({ name }) => name).join(", ")}. Add it from the document.`,
    },
  ];
};
