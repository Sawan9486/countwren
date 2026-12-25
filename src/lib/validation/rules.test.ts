import { describe, expect, test } from "vitest";
import { context, goodDocument, line } from "../../../tests/good-document";
import { RULES, runAll, type CheckedDocument, type FlagCode } from "./index";
import { FLAG_CODES } from "./types";

type Changes = Partial<CheckedDocument>;
interface Case {
  why: string;
  doc: Changes;
  /** Part of the sentence the person sees. */
  says?: string;
}

const taxLine = (label: string, rate: string, taxable: string | null, amount: string) => ({
  label,
  rate,
  taxable_amount: taxable,
  amount,
});
const indian = (buyerState: string, taxLines: CheckedDocument["tax_lines"]): Changes => ({
  currency: "INR",
  supplier: {
    name: "Test Printers",
    address: null,
    tax_id: "27ABKPK1234F1Z9",
    country: "IN",
  },
  buyer: { name: "Test Buyer", tax_id: `${buyerState}AAQFS5678M1Z2` },
  tax_lines: taxLines,
});
const issue = (code: "ambiguous_date" | "not_an_invoice", note = "") => ({
  code,
  field: null,
  note,
});
const confidence = (changes: Partial<CheckedDocument["confidence"]>) => ({
  confidence: { ...goodDocument().confidence, ...changes },
});

const CASES: Record<FlagCode, { pass: Case[]; fail: Case[] }> = {
  LINE_AMOUNT: {
    pass: [
      {
        why: "half a cent rounds up",
        doc: { line_items: [line({ quantity: "3", unit_price: "0.335", amount: "1.01" })] },
      },
      { why: "one cent off is allowed", doc: { line_items: [line({ amount: "1.01" })] } },
      {
        why: "no quantity printed",
        doc: { line_items: [line({ quantity: null, amount: "9.00" })] },
      },
      {
        why: "a discount line",
        doc: { line_items: [line({ unit_price: "-14.40", amount: "-14.40" })] },
      },
    ],
    fail: [
      {
        why: "two cents off",
        doc: {
          line_items: [line(), line({ quantity: "3", unit_price: "285.00", amount: "2280.00" })],
        },
        says: "Line 2: 3 x 285.00 is 855.00. Printed 2,280.00.",
      },
      { why: "just past the tolerance", doc: { line_items: [line({ amount: "1.02" })] } },
    ],
  },
  LINES_SUBTOTAL: {
    pass: [
      { why: "0.02 off over two lines", doc: { subtotal: "120.02" } },
      { why: "no subtotal printed", doc: { subtotal: null } },
      { why: "a line has no amount", doc: { line_items: [line({ amount: null })] } },
      {
        why: "gross lines above a net subtotal",
        doc: { amounts_include_tax: true, subtotal: "100.00", tax_total: "20.00" },
      },
    ],
    fail: [
      {
        why: "digits swapped",
        doc: { subtotal: "210.00" },
        says: "Sum of lines 120.00. Printed subtotal 210.00. Difference 90.00.",
      },
      { why: "0.03 off over two lines", doc: { subtotal: "120.03" } },
      {
        why: "0.06 off over many lines: the allowance stops at 0.05",
        doc: { line_items: Array.from({ length: 20 }, () => line()), subtotal: "20.06" },
      },
    ],
  },
  TAX_BREAKDOWN: {
    pass: [
      {
        why: "S18: four lines at two rates",
        doc: {
          tax_lines: [
            taxLine("CGST 2.5%", "2.5", "95560.00", "2389.00"),
            taxLine("SGST 2.5%", "2.5", "95560.00", "2389.00"),
            taxLine("CGST 9%", "9", "18500.00", "1665.00"),
            taxLine("SGST 9%", "9", "18500.00", "1665.00"),
          ],
        },
      },
      {
        why: "S11: tax inside the prices, 19.95 x 20 / 120",
        doc: {
          amounts_include_tax: true,
          total: "19.95",
          tax_lines: [taxLine("VAT 20% included", "20", null, "3.33")],
        },
      },
      {
        why: "no base printed and prices exclude tax",
        doc: { tax_lines: [taxLine("VAT", "20", null, "9.99")] },
      },
    ],
    fail: [
      {
        why: "wrong tax",
        doc: { currency: "GBP", tax_lines: [taxLine("VAT 20%", "20", "447.00", "98.40")] },
        says: "VAT 20% on 447.00 should be 89.40. Printed 98.40.",
      },
      {
        why: "tax added on top of prices that include it",
        doc: {
          amounts_include_tax: true,
          total: "19.95",
          tax_lines: [taxLine("VAT 20%", "20", null, "3.99")],
        },
        says: "VAT 20% in 19.95 should be 3.33.",
      },
    ],
  },
  TAX_TOTAL: {
    pass: [
      { why: "no tax lines", doc: { tax_lines: [], tax_total: "5.00" } },
      { why: "one cent off", doc: { tax_total: "24.01" } },
    ],
    fail: [
      {
        why: "one of two lines left out",
        doc: {
          tax_lines: [
            taxLine("CGST 9%", "9", null, "909.00"),
            taxLine("SGST 9%", "9", null, "909.00"),
          ],
          tax_total: "909.00",
        },
        says: "The tax lines add up to 1,818.00. Printed tax 909.00.",
      },
    ],
  },
  GRAND_TOTAL: {
    pass: [
      {
        why: "S02: shipping outside the tax",
        doc: { subtotal: "415.00", tax_total: "34.24", shipping_total: "24.00", total: "473.24" },
      },
      {
        why: "S15: round off",
        doc: {
          subtotal: "4749.00",
          tax_total: "854.82",
          rounding_adjustment: "0.18",
          total: "5604.00",
        },
      },
      { why: "discount read as positive", doc: { discount_total: "20.00", total: "124.00" } },
      { why: "discount read as negative", doc: { discount_total: "-20.00", total: "124.00" } },
      {
        why: "S17: only lines and a total",
        doc: { subtotal: null, tax_lines: [], tax_total: null, total: "120.00" },
      },
      {
        why: "S11: prices include tax",
        doc: { amounts_include_tax: true, subtotal: null, total: "120.00" },
      },
      { why: "S16: tax lines without their sum", doc: { tax_total: null } },
      { why: "no total printed", doc: { total: null } },
    ],
    fail: [
      {
        why: "tax left out of the total",
        doc: { total: "120.00" },
        says: "Subtotal + tax = 144.00. Printed total 120.00.",
      },
      {
        why: "a document that asks for a total of nothing",
        doc: { total: "0.00" },
      },
      {
        why: "tax added twice to inclusive prices",
        doc: { amounts_include_tax: true, subtotal: null, total: "144.00" },
        says: "The lines, with tax included, come to 120.00. Printed total 144.00.",
      },
    ],
  },
  AMOUNT_DUE: {
    pass: [
      {
        why: "S07: deposit paid",
        doc: { total: "535.84", amount_paid: "200.00", amount_due: "335.84" },
      },
      {
        why: "S04: paid in full",
        doc: { total: "42.00", amount_paid: "42.00", amount_due: "0.00" },
      },
      { why: "not printed", doc: { amount_due: null } },
    ],
    fail: [
      {
        why: "deposit ignored",
        doc: { total: "535.84", amount_paid: "200.00", amount_due: "535.84" },
        says: "Total 535.84 less 200.00 paid is 335.84. Printed amount due 535.84.",
      },
    ],
  },
  GST_SPLIT: {
    pass: [
      {
        why: "S14: one state, equal halves",
        doc: indian("27", [
          taxLine("CGST 9%", "9", null, "909.00"),
          taxLine("SGST 9%", "9", null, "909.00"),
        ]),
      },
      {
        why: "S15: two states, IGST",
        doc: indian("29", [taxLine("IGST 18%", "18", null, "854.82")]),
      },
      {
        why: "S18: halves at two rates, in any order",
        doc: indian("27", [
          taxLine("CGST 2.5%", "2.5", null, "2389.00"),
          taxLine("CGST 9%", "9", null, "1665.00"),
          taxLine("SGST 9%", "9", null, "1665.00"),
          taxLine("SGST 2.5%", "2.5", null, "2389.00"),
        ]),
      },
      {
        why: "buyer without a GSTIN",
        doc: {
          ...indian("27", [taxLine("IGST 18%", "18", null, "1.00")]),
          buyer: { name: "A", tax_id: null },
        },
      },
    ],
    fail: [
      {
        why: "IGST within one state",
        doc: indian("27", [taxLine("IGST 18%", "18", null, "1818.00")]),
        says: "both in state 27, so the tax should be CGST and SGST",
      },
      {
        why: "CGST and SGST between states",
        doc: indian("29", [
          taxLine("CGST 9%", "9", null, "9.00"),
          taxLine("SGST 9%", "9", null, "9.00"),
        ]),
        says: "should be IGST",
      },
      {
        why: "unequal halves",
        doc: indian("27", [
          taxLine("CGST 9%", "9", null, "909.00"),
          taxLine("SGST 9%", "9", null, "990.00"),
        ]),
        says: "equal halves",
      },
      { why: "one half missing", doc: indian("27", [taxLine("CGST 9%", "9", null, "909.00")]) },
    ],
  },
  ROUNDING_LARGE: {
    pass: [
      { why: "exactly 1.00", doc: { rounding_adjustment: "-1.00" } },
      { why: "small", doc: { rounding_adjustment: "0.18" } },
    ],
    fail: [{ why: "1.01", doc: { rounding_adjustment: "-1.01" }, says: "more than 1.00" }],
  },
  DATE_FUTURE: {
    pass: [{ why: "tomorrow", doc: { issue_date: "2026-11-25" } }],
    fail: [
      {
        why: "the day after",
        doc: { issue_date: "2026-11-26" },
        says: "26 Nov 2026 is in the future",
      },
    ],
  },
  DATE_OLD: {
    pass: [
      { why: "exactly two years", doc: { issue_date: "2024-11-24" } },
      { why: "no date", doc: { issue_date: null } },
    ],
    fail: [{ why: "a day more", doc: { issue_date: "2024-11-23" }, says: "more than 2 years ago" }],
  },
  DUE_BEFORE_ISSUE: {
    pass: [
      { why: "due the same day", doc: { due_date: "2026-11-10" } },
      { why: "no due date", doc: { due_date: null } },
    ],
    fail: [
      {
        why: "S12",
        doc: { issue_date: "2026-11-18", due_date: "2026-11-04" },
        says: "Due date 04 Nov 2026 is before the issue date 18 Nov 2026.",
      },
    ],
  },
  DUE_FAR: {
    pass: [{ why: "180 days", doc: { issue_date: "2026-01-01", due_date: "2026-06-30" } }],
    fail: [
      {
        why: "181 days",
        doc: { issue_date: "2026-01-01", due_date: "2026-07-01" },
        says: "181 days",
      },
    ],
  },
  DATE_AMBIGUOUS: {
    pass: [{ why: "S19: the reader was sure", doc: { date_as_printed: "04/11/2026" } }],
    fail: [
      {
        why: "the reader wasn't",
        doc: {
          issue_date: "2026-11-04",
          date_as_printed: "04/11/2026",
          issues: [issue("ambiguous_date")],
        },
        says: "04/11/2026 could be 4 Nov or 11 Apr. Read as 4 Nov from the supplier's country.",
      },
      {
        why: "nothing printed to quote",
        doc: { date_as_printed: null, issue_date: null, issues: [issue("ambiguous_date")] },
        says: "The date can be read in more than one way.",
      },
    ],
  },
  DUPLICATE_NUMBER: {
    pass: [
      { why: "a different number", doc: { invoice_number: "EX-88211" } },
      { why: "no number", doc: { invoice_number: null } },
    ],
    fail: [
      {
        why: "same number, written differently",
        doc: {
          invoice_number: "#ex-88210",
          supplier: { name: "EXAMPLE HOSTING, INC", address: null, tax_id: null, country: "US" },
        },
        says: "Same supplier and invoice number as D-0004, approved on 18 Nov.",
      },
    ],
  },
  MISSING_REQUIRED: {
    pass: [
      { why: "not an invoice", doc: { document_type: "other", total: null, currency: null } },
      { why: "a receipt with everything", doc: { document_type: "receipt" } },
    ],
    fail: [
      {
        why: "two missing",
        doc: { total: null, currency: null },
        says: "Missing: currency, total.",
      },
      {
        why: "a blank name",
        doc: { supplier: { name: "  ", address: null, tax_id: null, country: null } },
        says: "supplier name",
      },
    ],
  },
  LOW_CONFIDENCE: {
    pass: [{ why: "exactly 0.80", doc: confidence({ issue_date: 0.8 }) }],
    fail: [
      {
        why: "S11",
        doc: confidence({ issue_date: 0.71 }),
        says: "Low confidence on issue date (0.71). Check it against the document.",
      },
      {
        why: "S17: two fields, one flag",
        doc: confidence({ total: 0.62, line_items: 0.58 }),
        says: "Low confidence on line items (0.58) and total (0.62). Check them",
      },
    ],
  },
  TAX_ID_FORMAT: {
    pass: [
      {
        why: "none printed",
        doc: { supplier: { name: "A", address: null, tax_id: null, country: "GB" } },
      },
      {
        why: "an unknown country",
        doc: { supplier: { name: "A", address: null, tax_id: "X1", country: "FR" } },
      },
      { why: "GSTINs of both sides", doc: indian("29", []) },
    ],
    fail: [
      {
        why: "a digit short",
        doc: { supplier: { name: "A", address: null, tax_id: "GB 317 2290 4", country: "GB" } },
        says: "GB 317 2290 4 doesn't look like a UK VAT number",
      },
      {
        why: "a buyer's GSTIN with a wrong state",
        doc: indian("00", []),
        says: "The buyer's tax ID",
      },
    ],
  },
  NOT_AN_INVOICE: {
    pass: [{ why: "a credit note", doc: { document_type: "credit_note" } }],
    fail: [
      {
        why: "S13",
        doc: {
          document_type: "other",
          issues: [issue("not_an_invoice", "Delivery note without prices.")],
        },
        says: "Delivery note without prices.",
      },
    ],
  },
  EXTRACTION_INVALID: {
    pass: [{ why: "read in full", doc: { extraction_invalid: false } }],
    fail: [{ why: "read in part", doc: { extraction_invalid: true }, says: "couldn't be read" }],
  },
};

const withDuplicates = {
  ...context,
  findDuplicate: (supplier: string, number: string) =>
    supplier === "example hosting" && number === "EX-88210"
      ? { id: "4", ref: "D-0004", state: "approved on 18 Nov" }
      : null,
};

describe.each(FLAG_CODES)("%s", (code) => {
  const { pass, fail } = CASES[code];
  test.each(pass)("passes: $why", ({ doc }) => {
    expect(RULES[code](goodDocument(doc), withDuplicates)).toEqual([]);
  });
  test.each(fail)("fails: $why", ({ doc, says }) => {
    const flags = RULES[code](goodDocument(doc), withDuplicates);
    expect(flags).toHaveLength(1);
    expect(flags[0]!.code).toBe(code);
    if (says) expect(flags[0]!.message).toContain(says);
  });
});

test("a correct invoice has no flags at all", () => {
  expect(runAll(goodDocument(), context)).toEqual([]);
});

test("errors come before warnings", () => {
  const flags = runAll(
    goodDocument({ ...confidence({ total: 0.5 }), total: "1.00", amount_due: "1.00" }),
    context,
  );
  expect(flags.map((flag) => flag.code)).toEqual(["GRAND_TOTAL", "LOW_CONFIDENCE"]);
});

test("the duplicate flag links to the other document", () => {
  const flags = runAll(
    goodDocument({
      invoice_number: "EX-88210",
      supplier: { name: "Example Hosting Inc.", address: null, tax_id: null, country: "US" },
    }),
    withDuplicates,
  );
  expect(flags[0]!.relatedDocumentId).toBe("4");
});
