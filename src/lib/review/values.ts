import { Decimal } from "decimal.js";
import type { z } from "zod";
import { Extraction } from "../ai/extraction-schema.ts";

/** The values a person can change. The model's own notes about its reading stay as they were. */
export const Values = Extraction.omit({
  confidence: true,
  issues: true,
  date_as_printed: true,
}).extend({
  line_items: Extraction.shape.line_items.max(300),
  tax_lines: Extraction.shape.tax_lines.max(30),
});
export type Values = z.infer<typeof Values>;

/** What an edit sends: only what changed, with lists and people as a whole. */
export const Edit = Values.partial();
export type Edit = z.infer<typeof Edit>;

/** One way to write each number: the database says "14.0000" where people and messages say "14". */
export function plain(value: string | null, decimals: number): string | null {
  if (value === null) return null;
  const number = new Decimal(value);
  return number.toFixed(Math.max(decimals, number.dp()));
}

const DECIMALS: Record<string, number> = {
  quantity: 0,
  tax_rate: 0,
  rate: 0,
  unit_price: 2,
  amount: 2,
  taxable_amount: 2,
  subtotal: 2,
  discount_total: 2,
  shipping_total: 2,
  tax_total: 2,
  rounding_adjustment: 2,
  total: 2,
  amount_paid: 2,
  amount_due: 2,
};

/** An empty box means that the value isn't on the document. */
export const tidy = (edit: Edit): Edit => tidied(edit) as Edit;

function tidied(value: unknown, key = ""): unknown {
  if (Array.isArray(value)) return value.map((row) => tidied(row));
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(
      Object.entries(value).map(([name, child]) => [name, tidied(child, name)]),
    );
  if (typeof value !== "string") return value;
  if (key in DECIMALS) return plain(value, DECIMALS[key]!);
  const text = value.trim();
  // A line always has a description and a label, even an empty one.
  return text === "" && key !== "description" && key !== "label" ? null : text;
}

export interface Change {
  /** A path such as "subtotal" or "line_items.3.amount". */
  field: string;
  from: string | null;
  to: string | null;
}

const show = (value: unknown) => (value === null || value === undefined ? null : String(value));

/** Every value that differs. A list that grew, shrank or changed order is one change. */
export function changesBetween(before: Values, after: Values): Change[] {
  return (Object.keys(after) as (keyof Values)[]).flatMap((key) => {
    const a: unknown = before[key];
    const b: unknown = after[key];
    if (Array.isArray(a) && Array.isArray(b)) {
      const lines = (count: number) => `${count} ${count === 1 ? "line" : "lines"}`;
      if (a.length !== b.length)
        return [{ field: key, from: lines(a.length), to: lines(b.length) }];
      const rows = (list: unknown[]) => list.map((row) => JSON.stringify(row, sorted(row)));
      const [was, is] = [rows(a), rows(b)];
      if (was.join() !== is.join() && was.toSorted().join() === is.toSorted().join())
        return [{ field: key, from: "printed order", to: "new order" }];
      return a.flatMap((row, i) => leaves(`${key}.${i}`, row, b[i]));
    }
    return leaves(key, a, b);
  });
}

const sorted = (row: unknown) => Object.keys(row as object).toSorted();

function leaves(path: string, a: unknown, b: unknown): Change[] {
  if (typeof b === "object" && b !== null)
    return Object.keys(b).flatMap((key) =>
      leaves(
        `${path}.${key}`,
        (a as Record<string, unknown> | null)?.[key],
        (b as Record<string, unknown>)[key],
      ),
    );
  const [from, to] = [show(a), show(b)];
  return from === to ? [] : [{ field: path, from, to }];
}

type Confidence = Extraction["confidence"];
const CONFIDENCE_OF: Record<string, keyof Confidence> = {
  "supplier.name": "supplier_name",
  invoice_number: "invoice_number",
  issue_date: "issue_date",
  due_date: "due_date",
  currency: "currency",
  subtotal: "subtotal",
  tax_total: "tax_total",
  total: "total",
};

/** A value that a person has typed is no longer a doubtful reading. */
export function afterEdits(
  read: Pick<Extraction, "confidence" | "issues">,
  edited: readonly string[],
): Pick<Extraction, "confidence" | "issues"> {
  const confidence = { ...read.confidence };
  for (const field of edited) {
    const key = field.startsWith("line_items") ? "line_items" : CONFIDENCE_OF[field];
    if (key) confidence[key] = 1;
  }
  const issues = edited.includes("issue_date")
    ? read.issues.filter((issue) => issue.code !== "ambiguous_date")
    : read.issues;
  return { confidence, issues };
}

/** For a document that nobody has read by machine: there is nothing to be unsure about. */
export const TYPED_BY_HAND: Pick<Extraction, "confidence" | "issues"> = {
  confidence: {
    supplier_name: 1,
    invoice_number: 1,
    issue_date: 1,
    due_date: 1,
    currency: 1,
    line_items: 1,
    subtotal: 1,
    tax_total: 1,
    total: 1,
  },
  issues: [],
};
