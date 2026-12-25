const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Returns the ISO date, or null when the day doesn't exist (31 Feb). */
export function toIso(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const real =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real && year >= 1900 && year <= 2200 ? date.toISOString().slice(0, 10) : null;
}

export function isIsoDate(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return !!match && toIso(Number(match[1]), Number(match[2]), Number(match[3])) === text;
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Two years before 29 Feb is 28 Feb. */
export function addYears(iso: string, years: number): string {
  const year = Number(iso.slice(0, 4)) + years;
  const month = Number(iso.slice(5, 7));
  return toIso(year, month, Number(iso.slice(8, 10))) ?? toIso(year, month, 28)!;
}

export function daysBetween(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
}

/** The calendar date in a timezone, so "today" is the bookkeeper's today and not the server's. */
export function todayIn(timezone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, dateStyle: "short" })
    .format(now)
    .slice(0, 10);
}

export type ParsedDate =
  | { kind: "ok"; iso: string }
  /** Both readings are real dates and the country doesn't settle it. Day-first reading first. */
  | { kind: "ambiguous"; options: [string, string] }
  | { kind: "invalid" };

const DAY_FIRST = new Set(["GB", "IN", "IE", "AU", "NZ"]);

/** Reads a date as printed or typed. Numeric dates follow the country: US month first, UK and India day first. */
export function parseDate(input: string, country: string | null = null): ParsedDate {
  const text = input.trim().replace(/\s+/g, " ");
  const ok = (iso: string | null): ParsedDate => (iso ? { kind: "ok", iso } : { kind: "invalid" });

  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (iso) return ok(toIso(Number(iso[1]), Number(iso[2]), Number(iso[3])));

  const dayName = /^(\d{1,2})(?:st|nd|rd|th)?[ -]([a-z]{3,9})\.?,?[ -](\d{2}|\d{4})$/i.exec(text);
  if (dayName) return ok(toIso(year(dayName[3]!), monthOf(dayName[2]!), Number(dayName[1])));

  const nameDay = /^([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/i.exec(text);
  if (nameDay) return ok(toIso(Number(nameDay[3]), monthOf(nameDay[1]!), Number(nameDay[2])));

  const numeric = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{2}|\d{4})$/.exec(text);
  if (!numeric) return { kind: "invalid" };
  const [first, second, y] = [Number(numeric[1]), Number(numeric[3]), year(numeric[4]!)];
  const dayFirst = toIso(y, second, first);
  const monthFirst = toIso(y, first, second);
  // Only one reading exists (13/11/2026), or both are the same day (05/05/2026).
  if (!dayFirst || !monthFirst || dayFirst === monthFirst) return ok(dayFirst ?? monthFirst);
  if (country === "US") return ok(monthFirst);
  if (country && DAY_FIRST.has(country)) return ok(dayFirst);
  return { kind: "ambiguous", options: [dayFirst, monthFirst] };
}

function monthOf(name: string): number {
  return MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
}

function year(text: string): number {
  return text.length === 2 ? 2000 + Number(text) : Number(text);
}
