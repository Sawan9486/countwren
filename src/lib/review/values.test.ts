import { expect, test } from "vitest";
import { goodDocument } from "../../../tests/good-document";
import { afterEdits, changesBetween, Edit, tidy, type Values } from "./values";

const values: Values = (() => {
  const { confidence, issues, date_as_printed, extraction_invalid, ...rest } = goodDocument();
  void [confidence, issues, date_as_printed, extraction_invalid];
  return rest;
})();

test("an empty box means that the value isn't on the document", () => {
  expect(
    tidy({
      invoice_number: "  ",
      supplier: { ...values.supplier, address: " 1 Mill Road ", tax_id: "" },
      line_items: [{ ...values.line_items[0]!, description: "  Paper ", code: " " }],
    }),
  ).toMatchObject({
    invoice_number: null,
    supplier: { address: "1 Mill Road", tax_id: null },
    line_items: [{ description: "Paper", code: null, amount: "100.00" }],
  });
  expect(tidy({ total: "1" })).toEqual({ total: "1.00" });
});

test("floats, unknown fields and amounts too large to store are refused", () => {
  for (const edit of [
    { total: 10.5 },
    { total: "1,000.00" },
    { total: "1.005" },
    { total: "1234567890123.00" },
    { status: "ready" },
    { issue_date: "2026-02-30" },
    { confidence: {} },
  ])
    expect(Edit.safeParse(edit).success, JSON.stringify(edit)).toBe(false);
});

test("each change is named by its path, and a moved line is one change", () => {
  const [first, second] = values.line_items as [Values["line_items"][0], Values["line_items"][0]];
  const changed = (more: Partial<Values>) => changesBetween(values, { ...values, ...more });
  expect(changed({})).toEqual([]);
  expect(changed({ line_items: [first, { ...second, amount: "21.00" }] })).toEqual([
    { field: "line_items.1.amount", from: "20.00", to: "21.00" },
  ]);
  expect(changed({ line_items: [second, first] })).toEqual([
    { field: "line_items", from: "printed order", to: "new order" },
  ]);
  expect(changed({ line_items: [first] })).toEqual([
    { field: "line_items", from: "2 lines", to: "1 line" },
  ]);
  expect(changed({ supplier: { ...values.supplier, country: null } })).toEqual([
    { field: "supplier.country", from: "GB", to: null },
  ]);
});

test("what a person typed is no longer doubtful", () => {
  const { confidence } = goodDocument();
  const read = {
    confidence: { ...confidence, total: 0.4, line_items: 0.5, subtotal: 0.6 },
    issues: [{ code: "ambiguous_date" as const, field: null, note: "" }],
  };
  const after = afterEdits(read, ["total", "line_items.2.amount", "issue_date"]);
  expect(after.confidence).toMatchObject({ total: 1, line_items: 1, subtotal: 0.6 });
  expect(after.issues).toEqual([]);
  expect(afterEdits(read, []).issues).toHaveLength(1);
});
