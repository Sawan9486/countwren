import { expect, test } from "vitest";
import { loadSamples } from "../../../scripts/samples/sample";
import { goodDocument } from "../../../tests/good-document";
import { runAll, type CheckedDocument } from "../validation";
import {
  checkRows,
  describe as describeProblem,
  editAt,
  noteFor,
  type ShownFlag,
} from "./problems";

const context = { today: "2026-11-24", findDuplicate: () => null };
const flagsOf = (doc: CheckedDocument): ShownFlag[] =>
  runAll(doc, context).map((flag) => ({ ...flag, related: null }));
const sample = (id: string) => loadSamples().find((one) => one.id === id)!.extraction;
const words = (doc: CheckedDocument) => {
  const { title, text, action } = describeProblem(flagsOf(doc)[0]!, doc);
  const sentence = text.map((part) => (typeof part === "string" ? part : part.figure)).join("");
  return { title, sentence, button: action?.label };
};

test("S03: the problem in one sentence, with a button that fixes it", () => {
  const doc = sample("S03");
  expect(words(doc)).toEqual({
    title: "The subtotal is $63.00 too high",
    sentence: "The lines add up to $1,007.00, but the invoice says $1,070.00.",
    button: "Use $1,007.00",
  });
  expect(checkRows(doc, flagsOf(doc))[0]).toEqual({
    label: "Line items match the subtotal",
    result: "fail",
    detail: "$63.00 off",
    field: "subtotal",
  });
  expect(noteFor("subtotal", flagsOf(doc), doc)).toEqual({ error: "Doesn't match the lines" });
});

test("a wrong line is named, and the fix goes into that line only", () => {
  const good = goodDocument();
  const doc = goodDocument({
    line_items: [good.line_items[0]!, { ...good.line_items[1]!, amount: "18.00" }],
  });
  expect(words(doc)).toMatchObject({ title: "Line 2 is £2.00 too low", button: "Use £20.00" });
  const { action } = describeProblem(flagsOf(doc)[0]!, doc);
  if (action?.do !== "use") throw new Error("no fix");
  expect({ ...doc, ...editAt(doc, action.field, action.value) }).toEqual(good);
});

test("every sample's first problem has a title and a way on, in the document's own words", () => {
  for (const { id, extraction } of loadSamples()) {
    const [flag] = flagsOf(extraction);
    if (!flag) continue;
    const { title, action } = describeProblem(flag, extraction);
    expect(title.split(" ").length, id).toBeGreaterThan(2);
    expect(action, id).toBeDefined();
  }
});

test("a check without anything to compare says so and never passes", () => {
  const empty = goodDocument({
    line_items: [],
    tax_lines: [],
    subtotal: null,
    tax_total: null,
    amount_due: null,
    supplier: { name: "A", address: null, tax_id: null, country: null },
  });
  const rows = checkRows(empty, flagsOf(empty));
  const results = Object.fromEntries(rows.map((row) => [row.label, row.result]));
  for (const label of [
    "Line items match the subtotal",
    "Each line multiplies out",
    "The tax matches its rate",
    "Subtotal plus tax is the total",
    "Tax numbers look right",
  ])
    expect(results[label], label).toBe("skipped");
  expect(checkRows(goodDocument(), []).every((row) => row.result === "pass")).toBe(true);
});
