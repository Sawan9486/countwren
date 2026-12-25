import type { Extraction } from "../ai/extraction-schema.ts";
import { normaliseInvoiceNumber, normaliseSupplier } from "../validation/normalise.ts";

/** What was read, as columns of a document. */
export function documentColumns(x: Omit<Extraction, "confidence" | "issues">) {
  return {
    document_type: x.document_type,
    supplier_name: x.supplier.name,
    supplier_name_norm: x.supplier.name && normaliseSupplier(x.supplier.name),
    supplier_address: x.supplier.address,
    supplier_tax_id: x.supplier.tax_id,
    supplier_country: x.supplier.country,
    buyer_name: x.buyer.name,
    buyer_tax_id: x.buyer.tax_id,
    invoice_number: x.invoice_number,
    invoice_number_norm: x.invoice_number && normaliseInvoiceNumber(x.invoice_number),
    issue_date: x.issue_date,
    due_date: x.due_date,
    date_as_printed: x.date_as_printed,
    currency: x.currency,
    amounts_include_tax: x.amounts_include_tax,
    subtotal: x.subtotal,
    discount_total: x.discount_total,
    shipping_total: x.shipping_total,
    tax_total: x.tax_total,
    rounding_adjustment: x.rounding_adjustment,
    total: x.total,
    amount_paid: x.amount_paid,
    amount_due: x.amount_due,
    payment_terms: x.payment_terms,
  };
}

export const rowsOf = <Row>(document_id: string, rows: Row[]) =>
  rows.map((row, i) => ({ document_id, position: i + 1, ...row }));
