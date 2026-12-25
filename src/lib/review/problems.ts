import { Decimal } from "decimal.js";
import { formatMoney } from "../format/money.ts";
import type { CheckedDocument, FlagCode } from "../validation";
import { lineAmounts, taxOf } from "../validation/maths.ts";
import type { Edit, Values } from "./values.ts";

/** A flag as the screen gets it. */
export interface ShownFlag {
  code: FlagCode;
  severity: "error" | "warning";
  fields: string[];
  expected: string | null;
  found: string | null;
  message: string;
  related: { id: string; ref: string } | null;
}

/** What a button beside a problem does. */
export type Action =
  | { do: "use"; label: string; field: string; value: string }
  | { do: "go"; label: string; field: string }
  | { do: "open"; label: string; id: string }
  | { do: "reject"; label: string; reason: "not_an_invoice" | "duplicate" };

export interface Problem {
  title: string;
  /** Amounts are marked, so that they can be set in the figures' typeface. */
  text: (string | { figure: string })[];
  action?: Action;
}

type Doc = Pick<CheckedDocument, "currency" | "document_type">;

const NOUN: Record<CheckedDocument["document_type"], string> = {
  invoice: "invoice",
  receipt: "receipt",
  credit_note: "credit note",
  other: "document",
};
export const nounOf = (doc: Pick<Doc, "document_type">) => NOUN[doc.document_type];

const SUMS: Partial<Record<FlagCode, [what: string, sum: string]>> = {
  LINES_SUBTOTAL: ["The subtotal", "The lines add up to"],
  TAX_TOTAL: ["The tax", "The tax lines add up to"],
  TAX_BREAKDOWN: ["The tax", "At its rate it comes to"],
  GRAND_TOTAL: ["The total", "The parts add up to"],
  AMOUNT_DUE: ["The amount due", "The total less what was paid is"],
  LINE_AMOUNT: ["Line", "Quantity times price is"],
};

/** The first thing a person reads: what is wrong, the numbers, and one button that deals with it. */
export function describe(flag: ShownFlag, doc: Doc): Problem {
  const [first] = flag.fields;
  const go: Action | undefined = first
    ? { do: "go", label: "Go to field", field: first }
    : undefined;
  const plain = (title: string, action: Action | undefined = go): Problem => ({
    title,
    text: [flag.message],
    ...(action && { action }),
  });

  const sum = SUMS[flag.code];
  if (sum && first && flag.expected !== null && flag.found !== null) {
    const money = (value: string) => formatMoney(value, doc.currency);
    const off = new Decimal(flag.found).minus(flag.expected);
    const what = flag.code === "LINE_AMOUNT" ? `Line ${Number(first.split(".")[1]) + 1}` : sum[0];
    return {
      title: `${what} is ${money(off.abs().toFixed(2))} too ${off.isNegative() ? "low" : "high"}`,
      text: [
        `${sum[1]} `,
        { figure: money(flag.expected) },
        `, but the ${nounOf(doc)} says `,
        { figure: money(flag.found) },
        ".",
      ],
      action: {
        do: "use",
        label: `Use ${money(flag.expected)}`,
        field: first,
        value: flag.expected,
      },
    };
  }

  switch (flag.code) {
    case "NOT_AN_INVOICE":
      return plain("This isn't an invoice", {
        do: "reject",
        label: "Reject it",
        reason: "not_an_invoice",
      });
    case "DUPLICATE_NUMBER":
      return plain(
        "This number was seen before",
        flag.related
          ? { do: "open", label: `Open ${flag.related.ref}`, id: flag.related.id }
          : undefined,
      );
    case "MISSING_REQUIRED":
      return plain(
        flag.fields.length === 1
          ? "One detail is missing"
          : `${flag.fields.length} details are missing`,
      );
    case "EXTRACTION_INVALID":
      return plain("Part of this couldn't be read");
    case "DUE_BEFORE_ISSUE":
      return plain("The due date is too early");
    case "DATE_FUTURE":
      return plain("The date is in the future");
    case "DATE_OLD":
      return plain("The date is over 2 years old");
    case "DUE_FAR":
      return plain("The due date is far away");
    case "DATE_AMBIGUOUS":
      return plain("The date can be read two ways");
    case "LOW_CONFIDENCE":
      return plain(
        flag.fields.length === 1
          ? "One detail is hard to read"
          : `${flag.fields.length} details are hard to read`,
      );
    case "GST_SPLIT":
      return plain("The GST split looks wrong");
    case "ROUNDING_LARGE":
      return plain("The rounding is unusually large");
    case "TAX_ID_FORMAT":
      return plain("A tax number looks wrong");
    default:
      return plain("This doesn't add up");
  }
}

const NOTES: Partial<Record<FlagCode, string>> = {
  LINES_SUBTOTAL: "Doesn't match the lines",
  TAX_TOTAL: "Doesn't match the tax lines",
  TAX_BREAKDOWN: "Doesn't match its rate",
  GRAND_TOTAL: "Doesn't add up",
  AMOUNT_DUE: "Doesn't match the total",
  MISSING_REQUIRED: "Missing",
  DUPLICATE_NUMBER: "Seen before",
  DUE_BEFORE_ISSUE: "Before the invoice date",
  DATE_FUTURE: "In the future",
  DATE_OLD: "Over 2 years ago",
  DUE_FAR: "Far away",
  DATE_AMBIGUOUS: "Can be read two ways",
  ROUNDING_LARGE: "Unusually large",
  TAX_ID_FORMAT: "Not the usual format",
  NOT_AN_INVOICE: "Not an invoice",
};

/** The few words under a field that a flag points at. */
export function noteFor(
  field: string,
  flags: readonly ShownFlag[],
  doc: CheckedDocument,
): { error?: string; warning?: string } {
  for (const flag of flags) {
    // A date that comes too early is about two dates. One note is enough.
    if (flag.code === "DUE_BEFORE_ISSUE" && field !== "due_date") continue;
    if (!flag.fields.includes(field)) continue;
    if (flag.code === "LINE_AMOUNT")
      return { error: `Should be ${formatMoney(flag.expected!, doc.currency)}` };
    if (flag.code === "LOW_CONFIDENCE") {
      const value = confidenceOf(field, doc.confidence);
      return { warning: `Low confidence${value === null ? "" : ` (${value.toFixed(2)})`}` };
    }
    const note = NOTES[flag.code];
    if (note) return flag.severity === "error" ? { error: note } : { warning: note };
  }
  return {};
}

function confidenceOf(field: string, confidence: CheckedDocument["confidence"]): number | null {
  const key = field === "supplier.name" ? "supplier_name" : field;
  return key in confidence ? confidence[key as keyof typeof confidence] : null;
}

export interface CheckRow {
  label: string;
  result: "pass" | "fail" | "look" | "skipped";
  detail?: string;
  field?: string;
}

const DATES: FlagCode[] = [
  "DUE_BEFORE_ISSUE",
  "DATE_FUTURE",
  "DATE_AMBIGUOUS",
  "DATE_OLD",
  "DUE_FAR",
];

/** Every check in words, including those that had nothing to compare, so a pass is never implied. */
export function checkRows(doc: CheckedDocument, flags: readonly ShownFlag[]): CheckRow[] {
  const row = (label: string, codes: FlagCode[], compared: boolean): CheckRow => {
    const flag = flags.find((one) => codes.includes(one.code));
    if (!flag) return { label, result: compared ? "pass" : "skipped" };
    const field = flag.fields[0];
    const off =
      SUMS[flag.code] && flag.expected !== null && flag.found !== null
        ? new Decimal(flag.found).minus(flag.expected).abs().toFixed(2)
        : null;
    return {
      label,
      result: flag.severity === "error" ? "fail" : "look",
      ...(off && { detail: `${formatMoney(off, doc.currency)} off` }),
      ...(field && { field }),
    };
  };
  const has = (value: unknown) => value !== null;
  const lines = lineAmounts(doc) !== null;
  const indian = doc.supplier.country === "IN";
  return [
    row("Line items match the subtotal", ["LINES_SUBTOTAL"], lines && has(doc.subtotal)),
    row(
      "Each line multiplies out",
      ["LINE_AMOUNT"],
      doc.line_items.some((line) => has(line.quantity) && has(line.unit_price) && has(line.amount)),
    ),
    row(
      "The tax matches its rate",
      ["TAX_BREAKDOWN", "TAX_TOTAL"],
      doc.tax_lines.some((line) => has(line.rate) && has(line.amount)),
    ),
    row(
      doc.amounts_include_tax ? "The lines come to the total" : "Subtotal plus tax is the total",
      ["GRAND_TOTAL"],
      has(doc.total) && (doc.amounts_include_tax ? lines : has(doc.subtotal) || lines),
    ),
    ...(has(doc.amount_due)
      ? [row("The amount due is right", ["AMOUNT_DUE"], has(doc.total))]
      : []),
    row("The dates make sense", DATES, has(doc.issue_date)),
    row("Not a duplicate", ["DUPLICATE_NUMBER"], has(doc.invoice_number) && has(doc.supplier.name)),
    row(
      "Tax numbers look right",
      ["TAX_ID_FORMAT"],
      has(doc.supplier.tax_id) || has(doc.buyer.tax_id),
    ),
    ...(indian
      ? [
          row(
            "CGST, SGST or IGST fits the states",
            ["GST_SPLIT"],
            has(doc.supplier.tax_id) && has(doc.buyer.tax_id) && doc.tax_lines.length > 0,
          ),
        ]
      : []),
    row("Nothing important is missing", ["MISSING_REQUIRED"], doc.document_type !== "other"),
    row("Every detail was easy to read", ["LOW_CONFIDENCE", "EXTRACTION_INVALID"], true),
  ];
}

/** "Checks pass" is only said when the sums could really be checked. */
export const sumsWereChecked = (doc: CheckedDocument) =>
  doc.total !== null &&
  lineAmounts(doc) !== null &&
  (doc.amounts_include_tax || taxOf(doc) !== null);

/** Turns a value for a path such as "line_items.3.amount" into the part of the document it changes. */
export function editAt(values: Values, path: string, value: string | null): Edit {
  const [key, ...rest] = path.split(".") as [keyof Values, ...string[]];
  const put = (node: unknown, [head, ...tail]: string[]): unknown => {
    if (head === undefined) return value;
    if (Array.isArray(node))
      return node.map((child, i) => (i === Number(head) ? put(child, tail) : (child as unknown)));
    return { ...(node as object), [head]: put((node as Record<string, unknown>)[head], tail) };
  };
  return { [key]: put(values[key], rest) } as Edit;
}
