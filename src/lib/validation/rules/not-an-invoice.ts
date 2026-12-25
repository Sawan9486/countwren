import type { Rule } from "../types.ts";

export const notAnInvoice: Rule = (doc) => {
  if (doc.document_type !== "other") return [];
  const note = doc.issues.find((issue) => issue.code === "not_an_invoice")?.note;
  return [
    {
      code: "NOT_AN_INVOICE",
      severity: "error",
      fields: ["document_type"],
      expected: "invoice or receipt",
      found: "other",
      message: `This doesn't look like an invoice or receipt.${note ? ` ${note}` : ""}`,
    },
  ];
};
