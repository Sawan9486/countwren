const SUFFIXES = new Set([
  "ltd",
  "limited",
  "llc",
  "llp",
  "lp",
  "plc",
  "inc",
  "incorporated",
  "corp",
  "corporation",
  "co",
  "company",
  "pvt",
  "private",
  "the",
]);

/** "Example Hosting, Inc." and "EXAMPLE HOSTING" give the same key. */
export function normaliseSupplier(name: string): string {
  const words = name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’.]/g, "")
    .split(/[^\p{Letter}\p{Number}]+/u)
    .filter(Boolean);
  const kept = words.filter((word) => !SUFFIXES.has(word));
  // A firm called "The Company Ltd" keeps its words rather than becoming nothing.
  return (kept.length > 0 ? kept : words).join(" ");
}

/** "#ex-88210" and "EX-88210" give the same key. Dashes and slashes stay: 1/12 is not 112. */
export function normaliseInvoiceNumber(number: string): string {
  return number.normalize("NFKC").toUpperCase().replace(/[\s#]/g, "");
}
