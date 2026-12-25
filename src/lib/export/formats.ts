import { z } from "zod";

export const ExportFormat = z.enum(["xlsx", "csv_documents", "csv_lines"]);
export type ExportFormat = z.infer<typeof ExportFormat>;

export const FORMATS: Record<ExportFormat, { name: string; short: string; note: string }> = {
  xlsx: { name: "Excel workbook", short: "XLSX", note: "Documents and line items on two sheets" },
  csv_documents: { name: "CSV, documents", short: "CSV", note: "One row for each document" },
  csv_lines: { name: "CSV, line items", short: "CSV", note: "One row for each line" },
};

/** The most documents one file can hold. */
export const MAX_DOCUMENTS = 500;
export const KEPT_DAYS = 30;
