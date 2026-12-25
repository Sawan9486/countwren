import { describe, expect, test } from "vitest";
import { normaliseInvoiceNumber, normaliseSupplier } from "./normalise";
import { checkTaxId, cleanTaxId, gstState } from "./tax-ids";

describe("supplier names", () => {
  test.each([
    ["Example Hosting Inc.", "EXAMPLE HOSTING, INC"],
    ["Test & Sons Stationers Ltd", "Test and Sons Stationers Limited"],
    ["The Example Café", "Example Cafe"],
    ["Example Cloud Services Pvt Ltd", "Example Cloud Services Private Limited"],
    ["Example Packaging Co.", "Example  Packaging"],
  ])("%s and %s are the same", (a, b) => {
    expect(normaliseSupplier(a)).toBe(normaliseSupplier(b));
  });

  test("different firms stay different", () => {
    expect(normaliseSupplier("Testmoor Wholesale")).not.toBe(
      normaliseSupplier("Testfield Wholesale"),
    );
  });

  test("a name made only of suffixes isn't lost", () => {
    expect(normaliseSupplier("The Company Ltd")).toBe("the company ltd");
  });
});

test("invoice numbers", () => {
  expect(normaliseInvoiceNumber("# ex-88210")).toBe("EX-88210");
  expect(normaliseInvoiceNumber("1/12")).not.toBe(normaliseInvoiceNumber("112"));
});

describe("tax IDs", () => {
  test.each([
    ["GB 317 2290 41", "GB"],
    ["317 2290 41", "GB"],
    ["VAT no. GB317229041", "GB"],
    ["GB 317 2290 41 001", "GB"],
    ["27ABKPK1234F1Z9", "IN"],
    ["27 abkpk 1234 f1z9", "IN"],
    ["00-5510382", "US"],
    ["EIN: 00-5510382", "US"],
  ])("%s is a %s format", (id, country) => {
    expect(checkTaxId(id, country)).toEqual({ ok: true });
  });

  test.each([
    ["GB 317 2290", "GB"],
    ["27ABKPK1234F1Y9", "IN"],
    ["45ABKPK1234F1Z9", "IN"],
    ["005510382", "US"],
    ["00-551038", "US"],
  ])("%s isn't a %s format", (id, country) => {
    expect(checkTaxId(id, country).ok).toBe(false);
  });

  test("the state comes from a GSTIN only", () => {
    expect(gstState("29AAHCT4321Q1Z7")).toBe("29");
    expect(gstState("GB 317 2290 41")).toBeNull();
    expect(gstState(null)).toBeNull();
    expect(cleanTaxId("GB 317 2290 41", "GB")).toBe("GB317229041");
  });
});
