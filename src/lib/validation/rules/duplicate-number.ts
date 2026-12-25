import { normaliseInvoiceNumber, normaliseSupplier } from "../normalise.ts";
import type { Rule } from "../types.ts";

export const duplicateNumber: Rule = (doc, { findDuplicate }) => {
  if (!doc.supplier.name || !doc.invoice_number) return [];
  const match = findDuplicate(
    normaliseSupplier(doc.supplier.name),
    normaliseInvoiceNumber(doc.invoice_number),
  );
  if (!match) return [];
  return [
    {
      code: "DUPLICATE_NUMBER",
      severity: "error",
      fields: ["invoice_number"],
      expected: null,
      found: doc.invoice_number,
      message: `Same supplier and invoice number as ${match.ref}, ${match.state}.`,
      relatedDocumentId: match.id,
    },
  ];
};
