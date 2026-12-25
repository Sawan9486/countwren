import { z } from "zod";

/**
 * Amounts travel as exact decimal strings: "1070.00", "-14.40", "8.25". The sizes are those of the
 * database columns, so a figure that can't be stored exactly is refused here and never rounded.
 */
const decimal = (digits: number, decimals: number) =>
  z
    .string()
    .regex(new RegExp(`^-?\\d{1,${digits}}(\\.\\d{1,${decimals}})?$`))
    .nullable();
const Money = decimal(12, 2);
const Measure = decimal(10, 4);
const Rate = decimal(3, 3);

const Text = z.string().max(1000);

const Day = z.iso
  .date()
  .refine((day) => day >= "1900" && day < "2200")
  .nullable();

const Confidence = z.number().min(0).max(1);

export const ISSUE_CODES = [
  "illegible",
  "handwritten",
  "crossed_out",
  "ambiguous_date",
  "missing_field",
  "not_an_invoice",
  "multiple_currencies",
  "partial_page",
  "skewed_or_blurred",
  "other",
] as const;

export const Extraction = z.strictObject({
  document_type: z.enum(["invoice", "receipt", "credit_note", "other"]),
  supplier: z.strictObject({
    name: Text.nullable(),
    address: Text.nullable(),
    tax_id: Text.nullable(),
    country: z.string().length(2).nullable(),
  }),
  buyer: z.strictObject({ name: Text.nullable(), tax_id: Text.nullable() }),
  invoice_number: Text.nullable(),
  issue_date: Day,
  due_date: Day,
  date_as_printed: Text.nullable(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .nullable(),
  amounts_include_tax: z.boolean(),
  line_items: z.array(
    z.strictObject({
      description: Text,
      code: Text.nullable(),
      quantity: Measure,
      unit_price: Measure,
      tax_rate: Rate,
      amount: Money,
    }),
  ),
  tax_lines: z.array(
    z.strictObject({ label: Text, rate: Rate, taxable_amount: Money, amount: Money }),
  ),
  subtotal: Money,
  discount_total: Money,
  shipping_total: Money,
  tax_total: Money,
  rounding_adjustment: Money,
  total: Money,
  amount_paid: Money,
  amount_due: Money,
  payment_terms: Text.nullable(),
  confidence: z.strictObject({
    supplier_name: Confidence,
    invoice_number: Confidence,
    issue_date: Confidence,
    due_date: Confidence,
    currency: Confidence,
    line_items: Confidence,
    subtotal: Confidence,
    tax_total: Confidence,
    total: Confidence,
  }),
  issues: z.array(
    z.strictObject({ code: z.enum(ISSUE_CODES), field: Text.nullable(), note: Text }),
  ),
});

export type Extraction = z.infer<typeof Extraction>;
