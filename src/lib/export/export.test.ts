import { getTableColumns } from "drizzle-orm";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { documents as documentsTable } from "../db/schema";
import { DOCUMENT_COLUMNS, LINE_COLUMNS, linesOf, type ExportDocument } from "./columns";
import { toCsv } from "./csv";
import { escapeCell, escapeCsvCell } from "./escape-cell";
import { toXlsx } from "./xlsx";

const line = (position: number, description: string, amount: string) =>
  ({
    position,
    description,
    code: "-7",
    quantity: "2.5000",
    unit_price: "0.1250",
    tax_rate: "17.500",
    amount,
  }) as ExportDocument["lines"][number];

const one: ExportDocument = {
  doc: {
    ...Object.fromEntries(Object.keys(getTableColumns(documentsTable)).map((key) => [key, null])),
    ref: "D-0001",
    document_type: "invoice",
    supplier_name: '=HYPERLINK("https://example.com","Ltd")',
    supplier_tax_id: null,
    supplier_country: "GB",
    invoice_number: "0042",
    issue_date: "2026-11-04",
    due_date: null,
    currency: "GBP",
    amounts_include_tax: false,
    subtotal: "999999999999.99",
    rounding_adjustment: "-0.10",
    total: "1070.10",
    status: "ready",
    approved_at: new Date("2026-11-18T10:05:00Z"),
    filename: 'a "b", c.pdf',
  } as unknown as ExportDocument["doc"],
  client: "Café ₹",
  approver: "Megan",
  lines: [line(1, "=SUM(A1)", "0.30"), line(2, "two\nlines; -yes", "-5.00")],
  taxes: [{ label: "VAT", rate: "20.000", amount: "214.02" } as ExportDocument["taxes"][number]],
  errors: ["TAX_TOTAL"],
  warnings: ["DUE_FAR", "DATE_OLD"],
};

describe("text that looks like a formula", () => {
  it.each(["=1+1", "+44 20", "-5 off", "@SUM(A1)", "\t=1", "\r=1", "\n=1", " =1+1", "＝1+1"])(
    "%j gets an apostrophe",
    (text) => {
      expect(escapeCell(text)).toBe(`'${text}`);
      expect(escapeCsvCell(text).startsWith("'")).toBe(true);
    },
  );

  it("leaves other text alone", () => {
    for (const text of ["Clay, 25 kg", "INV-004", "a=b", "3 - 2", ""]) {
      expect(escapeCell(text)).toBe(text);
      expect(escapeCsvCell(text)).toBe(text);
    }
  });

  it("can't start one behind a semicolon, tab or new line either, where CSV may be split", () => {
    expect(escapeCsvCell("x;=1+1")).toBe("x;'=1+1");
    expect(escapeCsvCell("x\n+1")).toBe("x\n'+1");
    expect(escapeCsvCell("x\t @y;-2")).toBe("x\t '@y;'-2");
  });
});

/** Reads CSV as RFC 4180 describes it. */
function parse(text: string): string[][] {
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const row = rows.at(-1)!;
    const char = text[i]!;
    if (quoted && char === '"' && text[i + 1] === '"') i++;
    else if (char === '"') {
      quoted = !quoted;
      continue;
    } else if (!quoted && char === ",") {
      row.push("");
      continue;
    } else if (!quoted && char === "\r" && text[i + 1] === "\n") {
      i++;
      if (i + 1 < text.length) rows.push([""]);
      continue;
    }
    row[row.length - 1] += char;
  }
  return rows;
}

describe("CSV", () => {
  const csv = toCsv(DOCUMENT_COLUMNS, [one]);
  const [head, row] = parse(csv.slice(1)) as [string[], string[]];
  const at = (key: string) => row[head.indexOf(key)];

  it("starts with a byte order mark and has the promised columns", () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(new Set(head).size).toBe(head.length);
    expect(head.join()).toBe(
      "document_ref,client,document_type,supplier_name,supplier_tax_id,supplier_country," +
        "invoice_number,issue_date,due_date,currency,amounts_include_tax,subtotal,discount_total," +
        "shipping_total,tax_total,rounding_adjustment,total,amount_paid,amount_due,payment_terms," +
        "status,approved_by,approved_at,override_note,error_flags,warning_flags,source_filename," +
        [1, 2, 3, 4].map((n) => `tax_${n}_label,tax_${n}_rate,tax_${n}_amount`).join(),
    );
    expect(LINE_COLUMNS.map((column) => column.key).join()).toBe(
      "document_ref,line_no,description,code,quantity,unit_price,tax_rate,amount,currency," +
        "supplier_name,invoice_number,issue_date",
    );
  });

  it("keeps every digit, ISO dates, and signs of real numbers", () => {
    expect(at("subtotal")).toBe("999999999999.99");
    expect(at("total")).toBe("1070.10");
    expect(at("rounding_adjustment")).toBe("-0.10");
    expect(at("issue_date")).toBe("2026-11-04");
    expect(at("due_date")).toBe("");
    expect(at("tax_1_rate")).toBe("20");
    expect(at("tax_2_label")).toBe("");
  });

  it("quotes and escapes text", () => {
    expect(at("source_filename")).toBe('a "b", c.pdf');
    expect(at("supplier_name")).toBe('\'=HYPERLINK("https://example.com","Ltd")');
    expect(at("client")).toBe("Café ₹");
    expect(at("warning_flags")).toBe("DUE_FAR, DATE_OLD");
    const lines = parse(toCsv(LINE_COLUMNS, linesOf([one])).slice(1));
    expect(lines.map((cells) => cells.slice(1, 8))).toEqual([
      ["line_no", "description", "code", "quantity", "unit_price", "tax_rate", "amount"],
      ["1", "'=SUM(A1)", "'-7", "2.5", "0.125", "17.5", "0.30"],
      ["2", "two\nlines; '-yes", "'-7", "2.5", "0.125", "17.5", "-5.00"],
    ]);
  });
});

describe("Excel", async () => {
  const book = new ExcelJS.Workbook();
  // The library's types ask for an older kind of buffer.
  await book.xlsx.load((await toXlsx([one])).buffer as unknown as ExcelJS.Buffer);
  const [documents, lines] = book.worksheets as [ExcelJS.Worksheet, ExcelJS.Worksheet];
  const at = (sheet: ExcelJS.Worksheet, row: number, key: string) => {
    const keys = (sheet.getRow(1).values as string[]).slice(1);
    return sheet.getRow(row).getCell(keys.indexOf(key) + 1);
  };

  it("has two sheets with a frozen header, a filter and set widths", () => {
    expect(book.worksheets.map((sheet) => sheet.name)).toEqual(["Documents", "Line items"]);
    for (const [sheet, columns, rows] of [
      [documents, DOCUMENT_COLUMNS, 2],
      [lines, LINE_COLUMNS, 3],
    ] as const) {
      expect(sheet.rowCount).toBe(rows);
      expect(sheet.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });
      expect(sheet.autoFilter).toMatch(new RegExp(`^A1:[A-Z]+${rows}$`));
      expect(columns.map((_, i) => sheet.getColumn(i + 1).width)).toEqual(
        columns.map((column) => column.width),
      );
    }
    expect(at(lines, 2, "document_ref").value).toBe(at(documents, 2, "document_ref").value);
  });

  it("holds amounts as exact numbers and dates as dates", () => {
    expect(at(documents, 2, "subtotal").value).toBe(999999999999.99);
    expect(at(documents, 2, "total")).toMatchObject({ value: 1070.1, numFmt: "#,##0.00##" });
    expect(at(documents, 2, "rounding_adjustment").value).toBe(-0.1);
    expect(at(documents, 2, "issue_date")).toMatchObject({
      type: ExcelJS.ValueType.Date,
      value: new Date("2026-11-04T00:00:00Z"),
      numFmt: "yyyy-mm-dd",
    });
    expect(at(documents, 2, "approved_at").value).toEqual(new Date("2026-11-18T10:05:00Z"));
    expect(at(documents, 2, "due_date").value).toBeNull();
    // An invoice number is a name, even when it looks like a number.
    expect(at(documents, 2, "invoice_number").value).toBe("0042");
  });

  it("holds no formula anywhere", () => {
    expect(at(lines, 2, "description").value).toBe("'=SUM(A1)");
    for (const sheet of book.worksheets)
      sheet.eachRow((row) =>
        row.eachCell((cell) => {
          expect(cell.type).not.toBe(ExcelJS.ValueType.Formula);
          expect(cell.type).not.toBe(ExcelJS.ValueType.Hyperlink);
          if (typeof cell.value === "string") expect(cell.value).not.toMatch(/^\s*[=+\-@]/);
        }),
      );
  });
});
