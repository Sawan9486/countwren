import type { documents, lineItems, taxLines } from "../db/schema";
import { plain } from "../review/values";

/** One approved document with everything its rows need. */
export interface ExportDocument {
  doc: typeof documents.$inferSelect;
  client: string | null;
  approver: string | null;
  lines: (typeof lineItems.$inferSelect)[];
  taxes: (typeof taxLines.$inferSelect)[];
  errors: string[];
  warnings: string[];
}

/** Amounts arrive as exact decimal text, and dates as ISO text. Each format writes them its way. */
export type Kind = "text" | "amount" | "number" | "date" | "time" | "yes_no";

export interface Column<Row> {
  key: string;
  kind: Kind;
  /** In characters, for Excel. */
  width: number;
  value: (row: Row) => string | null;
}

const column = <Row>(
  key: string,
  kind: Kind,
  width: number,
  value: Column<Row>["value"],
): Column<Row> => ({ key, kind, width, value });

const MAX_TAXES = 4;
type D = ExportDocument;

export const DOCUMENT_COLUMNS: Column<D>[] = [
  column<D>("document_ref", "text", 14, ({ doc }) => doc.ref),
  column<D>("client", "text", 26, ({ client }) => client),
  column<D>("document_type", "text", 15, ({ doc }) => doc.document_type),
  column<D>("supplier_name", "text", 32, ({ doc }) => doc.supplier_name),
  column<D>("supplier_tax_id", "text", 20, ({ doc }) => doc.supplier_tax_id),
  column<D>("supplier_country", "text", 16, ({ doc }) => doc.supplier_country),
  column<D>("invoice_number", "text", 22, ({ doc }) => doc.invoice_number),
  column<D>("issue_date", "date", 12, ({ doc }) => doc.issue_date),
  column<D>("due_date", "date", 12, ({ doc }) => doc.due_date),
  column<D>("currency", "text", 10, ({ doc }) => doc.currency),
  column<D>("amounts_include_tax", "yes_no", 20, ({ doc }) => String(doc.amounts_include_tax)),
  column<D>("subtotal", "amount", 14, ({ doc }) => doc.subtotal),
  column<D>("discount_total", "amount", 15, ({ doc }) => doc.discount_total),
  column<D>("shipping_total", "amount", 15, ({ doc }) => doc.shipping_total),
  column<D>("tax_total", "amount", 14, ({ doc }) => doc.tax_total),
  column<D>("rounding_adjustment", "amount", 20, ({ doc }) => doc.rounding_adjustment),
  column<D>("total", "amount", 14, ({ doc }) => doc.total),
  column<D>("amount_paid", "amount", 14, ({ doc }) => doc.amount_paid),
  column<D>("amount_due", "amount", 14, ({ doc }) => doc.amount_due),
  column<D>("payment_terms", "text", 24, ({ doc }) => doc.payment_terms),
  column<D>("status", "text", 11, ({ doc }) => doc.status),
  column<D>("approved_by", "text", 14, ({ approver }) => approver),
  column<D>("approved_at", "time", 18, ({ doc }) => doc.approved_at?.toISOString() ?? null),
  column<D>("override_note", "text", 30, ({ doc }) => doc.override_note),
  column<D>("error_flags", "text", 22, ({ errors }) => errors.join(", ") || null),
  column<D>("warning_flags", "text", 22, ({ warnings }) => warnings.join(", ") || null),
  column<D>("source_filename", "text", 34, ({ doc }) => doc.filename),
  ...Array.from({ length: MAX_TAXES }, (_, i) => [
    column<D>(`tax_${i + 1}_label`, "text", 14, ({ taxes }) => taxes[i]?.label ?? null),
    column<D>(`tax_${i + 1}_rate`, "number", 11, ({ taxes }) => plain(taxes[i]?.rate ?? null, 0)),
    column<D>(`tax_${i + 1}_amount`, "amount", 14, ({ taxes }) => taxes[i]?.amount ?? null),
  ]).flat(),
];

export interface ExportLine {
  doc: ExportDocument["doc"];
  line: ExportDocument["lines"][number];
}
type L = ExportLine;

export const LINE_COLUMNS: Column<L>[] = [
  column<L>("document_ref", "text", 14, ({ doc }) => doc.ref),
  column<L>("line_no", "number", 9, ({ line }) => String(line.position)),
  column<L>("description", "text", 44, ({ line }) => line.description),
  column<L>("code", "text", 14, ({ line }) => line.code),
  column<L>("quantity", "number", 11, ({ line }) => plain(line.quantity, 0)),
  column<L>("unit_price", "amount", 13, ({ line }) => plain(line.unit_price, 2)),
  column<L>("tax_rate", "number", 10, ({ line }) => plain(line.tax_rate, 0)),
  column<L>("amount", "amount", 14, ({ line }) => line.amount),
  column<L>("currency", "text", 10, ({ doc }) => doc.currency),
  column<L>("supplier_name", "text", 32, ({ doc }) => doc.supplier_name),
  column<L>("invoice_number", "text", 22, ({ doc }) => doc.invoice_number),
  column<L>("issue_date", "date", 12, ({ doc }) => doc.issue_date),
];

export const linesOf = (documents: ExportDocument[]): ExportLine[] =>
  documents.flatMap(({ doc, lines }) => lines.map((line) => ({ doc, line })));
