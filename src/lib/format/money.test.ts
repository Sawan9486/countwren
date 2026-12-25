import { expect, test } from "vitest";
import { formatAmount, formatMoney, formatQuantity } from "./money";
import { formatDate, formatShortDate } from "./dates";

test.each([
  ["1070.00", "GBP", "£1,070.00"],
  ["1070.00", "USD", "$1,070.00"],
  ["122168.00", "INR", "₹1,22,168.00"],
  ["-14.40", "GBP", "-£14.40"],
  ["1070", null, "1,070.00"],
])("formats %s %s", (value, currency, expected) => {
  expect(formatMoney(value, currency)).toBe(expected);
});

test("keeps digits a float would lose", () => {
  expect(formatAmount("900719925474099312.37", "USD")).toBe("900,719,925,474,099,312.37");
});

test("quantities are not padded", () => {
  expect(formatQuantity("14")).toBe("14");
  expect(formatQuantity("8.250")).toBe("8.25");
  expect(formatQuantity("100000", "INR")).toBe("1,00,000");
});

test("dates", () => {
  expect(formatDate("2026-11-04")).toBe("04 Nov 2026");
  expect(formatShortDate("2026-11-04")).toBe("4 Nov");
  expect(() => formatDate("4 Nov")).toThrow();
});
