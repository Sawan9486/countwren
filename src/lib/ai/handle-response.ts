import type { ExtractionResponse } from "./adapter.ts";
import { Extraction } from "./extraction-schema.ts";

export type Handled =
  | { outcome: "ok"; extraction: Extraction; raw: unknown }
  /** Didn't fit the schema. What could be kept is in `extraction`, or null if nothing could. */
  | { outcome: "invalid"; extraction: Extraction | null; raw: unknown }
  | { outcome: "refusal" | "max_tokens" | "error"; extraction: null; raw: null };

/** Far more than 16,000 tokens of text. Longer than this didn't come from the model. */
const MAX_TEXT = 200_000;

/** Every reading comes through here, whichever way it was made. Nothing skips the checks. */
export function handleResponse(
  response: Pick<ExtractionResponse, "stopReason" | "output">,
): Handled {
  // Why it stopped comes first: a refused or cut-off answer can still look like data.
  switch (response.stopReason) {
    case "end_turn":
      break;
    case "refusal":
      return { outcome: "refusal", extraction: null, raw: null };
    case "max_tokens":
    case "model_context_window_exceeded":
      return { outcome: "max_tokens", extraction: null, raw: null };
    default:
      return { outcome: "error", extraction: null, raw: null };
  }

  const raw = clean(parse(response.output));
  const value = fromWire(raw, EMPTY);
  const whole = Extraction.safeParse(value);
  if (whole.success) return { outcome: "ok", extraction: whole.data, raw };
  return { outcome: "invalid", extraction: salvage(value), raw };
}

function parse(output: unknown): unknown {
  if (typeof output !== "string") return output;
  if (output.length > MAX_TEXT) return null;
  try {
    return JSON.parse(output);
  } catch {
    return null;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Takes out what the database can't store: zero characters and broken halves of characters. */
function clean(value: unknown): unknown {
  if (typeof value === "string") return value.replaceAll("\0", "").toWellFormed();
  if (Array.isArray(value)) return value.map(clean);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [clean(key), clean(child)]),
  );
}

/** A document on which nothing could be read. An array holds one empty row as a pattern. */
const EMPTY = {
  document_type: "invoice",
  supplier: { name: null, address: null, tax_id: null, country: null },
  buyer: { name: null, tax_id: null },
  invoice_number: null,
  issue_date: null,
  due_date: null,
  date_as_printed: null,
  currency: null,
  amounts_include_tax: false,
  line_items: [
    { description: "", code: null, quantity: null, unit_price: null, tax_rate: null, amount: null },
  ],
  tax_lines: [{ label: "", rate: null, taxable_amount: null, amount: null }],
  subtotal: null,
  discount_total: null,
  shipping_total: null,
  tax_total: null,
  rounding_adjustment: null,
  total: null,
  amount_paid: null,
  amount_due: null,
  payment_terms: null,
  confidence: {
    supplier_name: 0,
    invoice_number: 0,
    issue_date: 0,
    due_date: 0,
    currency: 0,
    line_items: 0,
    subtotal: 0,
    tax_total: 0,
    total: 0,
  },
  issues: [{ code: "other", field: null, note: "" }],
} satisfies Extraction;

const UPPER = new Set(["currency", "country"]);
const LOWER = new Set(["document_type", "code"]);

/** On the wire "" means "not on the document", and codes can come in another letter case. */
function fromWire(value: unknown, pattern: unknown, key = ""): unknown {
  if (Array.isArray(pattern))
    return Array.isArray(value) ? value.map((row) => fromWire(row, pattern[0])) : value;
  if (isObject(pattern))
    return isObject(value)
      ? Object.fromEntries(
          Object.entries(value).map(([name, child]) => [
            name,
            fromWire(child, pattern[name], name),
          ]),
        )
      : value;
  if (typeof value !== "string") return value;
  if (pattern === null && value.trim() === "") return null;
  if (UPPER.has(key)) return value.toUpperCase();
  // An issue's code is one of ours. A line's code is a part number and stays as printed.
  if (LOWER.has(key) && typeof pattern === "string") return value.toLowerCase();
  return value;
}

/** Keeps every field that is right and empties the ones that aren't. */
function salvage(value: unknown): Extraction | null {
  if (!isObject(value)) return null;
  const doc = structuredClone(value);
  // Emptying an object shows the next problem inside it, so a few rounds can be needed.
  for (let round = 0; round < 5; round++) {
    const result = Extraction.safeParse(doc);
    if (result.success) return hasContent(result.data) ? result.data : null;
    for (const issue of result.error.issues) {
      const path = issue.path as (string | number)[];
      if (issue.code === "unrecognized_keys")
        for (const key of issue.keys) delete (at(doc, path) as Record<string, unknown>)[key];
      else if (path.length > 0) {
        const parent = at(doc, path.slice(0, -1)) as Record<string | number, unknown>;
        parent[path.at(-1)!] = emptyAt(path);
      }
    }
  }
  return null;
}

const at = (value: unknown, path: (string | number)[]): unknown =>
  path.reduce<unknown>((node, key) => (node as Record<string | number, unknown>)[key], value);

function emptyAt(path: (string | number)[]): unknown {
  const pattern = at(
    EMPTY,
    path.map((key) => (typeof key === "number" ? 0 : key)),
  );
  return Array.isArray(pattern) ? [] : structuredClone(pattern);
}

const hasContent = (x: Extraction) =>
  x.line_items.length > 0 || [x.supplier.name, x.invoice_number, x.total].some((v) => v !== null);
