const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

function parts(iso: string): [string, string, string] {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) throw new Error(`Not an ISO date: ${iso}`);
  return [match[1]!, match[2]!, match[3]!];
}

/** "2026-11-04" gives "04 Nov 2026". */
export function formatDate(iso: string): string {
  const [year, month, day] = parts(iso);
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`;
}

/** "2026-11-04" gives "4 Nov". */
export function formatShortDate(iso: string): string {
  const [, month, day] = parts(iso);
  return `${Number(day)} ${MONTHS[Number(month) - 1]}`;
}
