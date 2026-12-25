import ExcelJS from "exceljs";
import {
  DOCUMENT_COLUMNS,
  LINE_COLUMNS,
  linesOf,
  type Column,
  type ExportDocument,
} from "./columns";
import { escapeCell } from "./escape-cell";

/** Excel takes no more than this in one cell, and calls the file damaged above it. */
const LONGEST_TEXT = 32_000;
/** Before this, Excel's own calendar is a day off. */
const FIRST_SAFE_DATE = "1900-03-01";
const NUMBER_FORMATS = {
  amount: "#,##0.00##",
  number: "General",
  date: "yyyy-mm-dd",
  time: "yyyy-mm-dd hh:mm",
} as const;

/**
 * Amounts have at most 14 digits, and Excel keeps 15, so they reach the sheet exactly. This is the
 * one place where an amount becomes a number, because a cell can hold nothing else to add up.
 */
function cell<Row>({ kind, value }: Column<Row>, row: Row): ExcelJS.CellValue {
  const text = value(row);
  if (text === null) return null;
  switch (kind) {
    case "amount":
    case "number":
      return Number(text);
    case "date":
      return text < FIRST_SAFE_DATE ? text : new Date(`${text}T00:00:00Z`);
    case "time":
      return new Date(text);
    case "yes_no":
      return text === "true";
    case "text":
      return escapeCell(text.toWellFormed().slice(0, LONGEST_TEXT));
  }
}

function addSheet<Row>(
  book: ExcelJS.Workbook,
  name: string,
  columns: Column<Row>[],
  rows: Row[],
): void {
  const sheet = book.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = columns.map(({ key, kind, width }) => ({
    header: key,
    key,
    width,
    ...(kind in NUMBER_FORMATS && {
      style: { numFmt: NUMBER_FORMATS[kind as keyof typeof NUMBER_FORMATS] },
    }),
  }));
  for (const row of rows) sheet.addRow(columns.map((column) => cell(column, row)));
  sheet.getRow(1).font = { bold: true };
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: rows.length + 1, column: columns.length },
  };
}

export async function toXlsx(documents: ExportDocument[]): Promise<Uint8Array> {
  const book = new ExcelJS.Workbook();
  book.creator = "Countwren";
  addSheet(book, "Documents", DOCUMENT_COLUMNS, documents);
  addSheet(book, "Line items", LINE_COLUMNS, linesOf(documents));
  return new Uint8Array(await book.xlsx.writeBuffer());
}
