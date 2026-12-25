import { expect, test } from "vitest";
import { statusBadge } from "./status";

const error = (code: string) => ({ code, severity: "error" as const });
const warning = (code: string) => ({ code, severity: "warning" as const });

test.each([
  [[], "All checks pass"],
  [[error("LINES_SUBTOTAL")], "Doesn't add up"],
  [[warning("LOW_CONFIDENCE"), error("DUE_BEFORE_ISSUE")], "Check the date"],
  [[warning("DATE_AMBIGUOUS")], "Check the date"],
  [[error("LINES_SUBTOTAL"), error("DUPLICATE_NUMBER")], "Seen before"],
  [[error("NOT_AN_INVOICE"), error("DUPLICATE_NUMBER")], "Not an invoice"],
  [[error("MISSING_REQUIRED")], "Something's missing"],
  [[warning("LOW_CONFIDENCE")], "Check the details"],
])("the worst problem names a document in review: %j", (flags, label) => {
  expect(statusBadge("needs_review", flags).label).toBe(label);
});

test("an approved document says so, whatever its flags", () => {
  expect(statusBadge("ready", [error("LINES_SUBTOTAL")])).toEqual({
    tone: "success",
    label: "Ready",
  });
});
