import type { Extraction } from "../ai/extraction-schema.ts";

export const FLAG_CODES = [
  "LINE_AMOUNT",
  "LINES_SUBTOTAL",
  "TAX_BREAKDOWN",
  "TAX_TOTAL",
  "GRAND_TOTAL",
  "AMOUNT_DUE",
  "GST_SPLIT",
  "ROUNDING_LARGE",
  "DATE_FUTURE",
  "DATE_OLD",
  "DUE_BEFORE_ISSUE",
  "DUE_FAR",
  "DATE_AMBIGUOUS",
  "DUPLICATE_NUMBER",
  "MISSING_REQUIRED",
  "LOW_CONFIDENCE",
  "TAX_ID_FORMAT",
  "NOT_AN_INVOICE",
  "EXTRACTION_INVALID",
] as const;

export type FlagCode = (typeof FLAG_CODES)[number];

export interface Flag {
  code: FlagCode;
  severity: "error" | "warning";
  /** Paths such as "subtotal" or "line_items.3.amount". */
  fields: string[];
  expected: string | null;
  found: string | null;
  /** One sentence with the numbers in it. */
  message: string;
  relatedDocumentId?: string;
}

/** The document's current values. Amounts are exact decimal strings; null means not printed. */
export type CheckedDocument = Extraction & {
  /** Set when the reading didn't fit the schema and only part of it was kept. */
  extraction_invalid?: boolean;
};

export interface DuplicateMatch {
  id: string;
  ref: string;
  /** For example "approved on 18 Nov". */
  state: string;
}

export interface CheckContext {
  /** ISO date in the workspace's timezone. */
  today: string;
  /** Another document, not rejected, with the same supplier and number keys. */
  findDuplicate: (supplierKey: string, numberKey: string) => DuplicateMatch | null;
}

/** Pure: same document and context, same answer. Returns every problem it finds. */
export type Rule = (doc: CheckedDocument, context: CheckContext) => Flag[];
