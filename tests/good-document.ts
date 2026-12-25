import type { CheckContext, CheckedDocument } from "@/lib/validation/types";

/** A small correct UK invoice for tests: 2 x 50.00 + 1 x 20.00, VAT 20%, total 144.00. */
export function goodDocument(changes: Partial<CheckedDocument> = {}): CheckedDocument {
  return {
    document_type: "invoice",
    supplier: { name: "Test Supplies Ltd", address: null, tax_id: "GB 317 2290 41", country: "GB" },
    buyer: { name: "Test Buyer", tax_id: null },
    invoice_number: "T-1",
    issue_date: "2026-11-10",
    due_date: "2026-12-10",
    date_as_printed: "10/11/2026",
    currency: "GBP",
    amounts_include_tax: false,
    line_items: [
      line({ quantity: "2", unit_price: "50.00", amount: "100.00" }),
      line({ quantity: "1", unit_price: "20.00", amount: "20.00" }),
    ],
    tax_lines: [{ label: "VAT 20%", rate: "20", taxable_amount: "120.00", amount: "24.00" }],
    subtotal: "120.00",
    discount_total: null,
    shipping_total: null,
    tax_total: "24.00",
    rounding_adjustment: null,
    total: "144.00",
    amount_paid: null,
    amount_due: "144.00",
    payment_terms: "30 days",
    confidence: {
      supplier_name: 0.98,
      invoice_number: 0.98,
      issue_date: 0.98,
      due_date: 0.98,
      currency: 0.98,
      line_items: 0.98,
      subtotal: 0.98,
      tax_total: 0.98,
      total: 0.98,
    },
    issues: [],
    ...changes,
  };
}

type Line = CheckedDocument["line_items"][number];

export function line(changes: Partial<Line> = {}): Line {
  return {
    description: "Item",
    code: null,
    quantity: "1",
    unit_price: "1.00",
    tax_rate: null,
    amount: "1.00",
    ...changes,
  };
}

export const context: CheckContext = { today: "2026-11-24", findDuplicate: () => null };
