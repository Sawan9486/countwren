import type { Column } from "./columns";
import { escapeCsvCell } from "./escape-cell";

const quote = (text: string) =>
  /[",\r\n;\t]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;

/** Numbers keep every digit they have in the database, and dates stay as ISO writes them. */
function cell<Row>({ kind, value }: Column<Row>, row: Row): string {
  const text = value(row);
  if (text === null) return "";
  return kind === "text" ? quote(escapeCsvCell(text)) : text;
}

/** With a byte order mark, so that Excel reads "₹" and "é" correctly. */
export function toCsv<Row>(columns: Column<Row>[], rows: Row[]): string {
  const lines = [
    columns.map((column) => column.key),
    ...rows.map((row) => columns.map((column) => cell(column, row))),
  ];
  return `﻿${lines.map((line) => line.join(",")).join("\r\n")}\r\n`;
}
