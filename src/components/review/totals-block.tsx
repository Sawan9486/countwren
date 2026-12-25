import { Decimal } from "decimal.js";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";

export interface TotalsRow {
  label: string;
  computed: string | null;
  printed: string | null;
}

/** What the numbers come to, beside what the document says. */
export function TotalsBlock({ rows, currency }: { rows: TotalsRow[]; currency: string | null }) {
  const show = (value: string | null) => (value === null ? "–" : formatMoney(value, currency));
  return (
    <table className="w-full text-left">
      <caption className="sr-only">Calculated and printed totals</caption>
      <thead className="text-label text-ink-muted">
        <tr>
          <th scope="col" className="pb-1.5 font-semibold">
            <span className="sr-only">Amount</span>
          </th>
          {["Calculated", "Printed", "Difference"].map((heading) => (
            <th
              key={heading}
              scope="col"
              className="pb-1.5 pl-3 max-xs:pl-1.5 text-right font-semibold"
            >
              {heading}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="num font-medium max-xs:text-xs">
        {rows.map(({ label, computed, printed }) => {
          const difference =
            computed === null || printed === null ? null : new Decimal(printed).minus(computed);
          const off = difference !== null && !difference.isZero();
          return (
            <tr key={label} className="border-t border-divider">
              <th scope="row" className="py-2.5 font-sans font-medium">
                {label}
              </th>
              <td className="pl-3 max-xs:pl-1.5 text-right whitespace-nowrap">{show(computed)}</td>
              <td className="pl-3 max-xs:pl-1.5 text-right whitespace-nowrap">{show(printed)}</td>
              <td
                className={cn(
                  "pl-3 max-xs:pl-1.5 text-right whitespace-nowrap",
                  off ? "font-bold text-error-text" : "text-ink-muted",
                )}
              >
                {show(difference?.toFixed(2) ?? null)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
