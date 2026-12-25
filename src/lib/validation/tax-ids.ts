/**
 * Checks the format only, never that a number is registered. The check digits are left out on
 * purpose: a misread digit is for the reader to catch, and "valid" would promise too much.
 */
const FORMATS: Record<string, { name: string; pattern: RegExp; example: string }> = {
  GB: { name: "UK VAT number", pattern: /^GB(\d{9}|\d{12})$/, example: "GB 123 4567 89" },
  IN: {
    name: "GSTIN",
    pattern: /^(0[1-9]|[1-3]\d|97|99)[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
    example: "27ABCDE1234F1Z5",
  },
  US: { name: "EIN", pattern: /^\d{2}-\d{7}$/, example: "12-3456789" },
};

export function cleanTaxId(taxId: string, country: string | null): string {
  const text = taxId.toUpperCase().replace(/[\s.]/g, "");
  if (country === "US") return text.replace(/^EIN:?/, "");
  const bare = text.replace(/-/g, "").replace(/^(VAT|GSTIN)(NO|REG)?:?/, "");
  // UK invoices often print the number without its GB prefix.
  return country === "GB" && /^\d+$/.test(bare) ? `GB${bare}` : bare;
}

export type TaxIdCheck = { ok: true } | { ok: false; name: string; example: string };

/** Countries without a known format always pass. */
export function checkTaxId(taxId: string, country: string | null): TaxIdCheck {
  const format = FORMATS[country ?? ""];
  if (!format || format.pattern.test(cleanTaxId(taxId, country))) return { ok: true };
  return { ok: false, name: format.name, example: format.example };
}

/** The first two digits of a GSTIN are the state. Null when it isn't a GSTIN. */
export function gstState(taxId: string | null): string | null {
  if (!taxId) return null;
  const id = cleanTaxId(taxId, "IN");
  return FORMATS.IN!.pattern.test(id) ? id.slice(0, 2) : null;
}
