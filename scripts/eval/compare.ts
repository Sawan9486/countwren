import { Decimal } from "decimal.js";
import type { Extraction } from "../../src/lib/ai/extraction-schema.ts";

export interface FieldResult {
  field: string;
  same: boolean;
  truth: string | null;
  read: string | null;
}

const flatten = (value: unknown, path = ""): [string, string | null][] =>
  typeof value === "object" && value !== null
    ? Object.entries(value).flatMap(([key, child]) => flatten(child, path ? `${path}.${key}` : key))
    : [[path, value === null ? null : String(value)]];

const AMOUNT =
  /(^|\.)(quantity|unit_price|tax_rate|rate|taxable_amount|amount|subtotal|\w+_total|total|rounding_adjustment|amount_paid|amount_due)$/;
const plain = (text: string) =>
  text.normalize("NFKC").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim().toLowerCase();

function same(field: string, a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  if (AMOUNT.test(field)) return new Decimal(a).equals(b);
  return plain(a) === plain(b);
}

/** Field by field: words without regard to case and spacing, amounts and dates exactly. */
export function compare(truth: Extraction, read: Extraction): FieldResult[] {
  const [expected, found] = [truth, read].map(
    (reading) => new Map(flatten({ ...reading, confidence: null, issues: null })),
  ) as [Map<string, string | null>, Map<string, string | null>];
  return [...new Set([...expected.keys(), ...found.keys()])]
    .map((field) => {
      const a = expected.get(field) ?? null;
      const b = found.get(field) ?? null;
      return { field, truth: a, read: b, same: same(field, a, b) };
    })
    .filter(({ truth: a, read: b }) => a !== null || b !== null);
}
