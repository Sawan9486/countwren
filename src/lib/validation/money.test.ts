import { describe, expect, test } from "vitest";
import { parseMoney } from "./money";

describe("reads clear amounts", () => {
  test.each([
    ["1,22,168.00", "122168.00"],
    ["£1,070", "1070.00"],
    ["$1,070.00", "1070.00"],
    ["1070", "1070.00"],
    ["₹ 4,500/-", "4500.00"],
    ["Rs. 1,00,00,000", "10000000.00"],
    ["USD 12.5", "12.50"],
    ["12.50 GBP", "12.50"],
    ["-14.40", "-14.40"],
    ["-£14.40", "-14.40"],
    ["£-14.40", "-14.40"],
    ["(14.40)", "-14.40"],
    [".5", "0.50"],
    ["-0.00", "0.00"],
    ["1,234,567.89", "1234567.89"],
    [" 42 ", "42.00"],
  ])("%s", (input, value) => {
    expect(parseMoney(input)).toEqual({ ok: true, value });
  });
});

describe("refuses anything unclear", () => {
  test.each([
    "",
    "1.070,00",
    "1,07",
    "1,0700",
    "12,3456",
    "1.070",
    "1.2.3",
    "ten",
    "1,,000",
    "£",
    "1 070",
    "1e5",
    "Infinity",
  ])("%j", (input) => {
    expect(parseMoney(input).ok).toBe(false);
  });
});

test("a decimal comma is read only when the caller says so", () => {
  expect(parseMoney("1.070,00", { decimal: "," })).toEqual({ ok: true, value: "1070.00" });
  expect(parseMoney("1,070.00", { decimal: "," }).ok).toBe(false);
});

test("unit prices can have four decimals", () => {
  expect(parseMoney("0.0125", { maxDecimals: 4 })).toEqual({ ok: true, value: "0.0125" });
});
