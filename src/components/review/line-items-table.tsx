import { Decimal } from "decimal.js";
import { cn } from "@/lib/cn";
import { formatAmount, formatQuantity } from "@/lib/format/money";

export interface LineItem {
  description: string;
  quantity: string | null;
  unit_price: string | null;
  amount: string | null;
}

/** Lines as read. When quantity times price isn't the printed amount, both are shown. */
export function LineItemsTable({
  lines,
  currency,
  compact,
}: {
  lines: LineItem[];
  currency: string | null;
  /** For the narrow panel: quantity and price move under the description. */
  compact?: boolean;
}) {
  const head = "pb-1.5 font-semibold";
  return (
    <table className="w-full text-left">
      <caption className="sr-only">Line items</caption>
      <thead className="text-label text-ink-muted">
        <tr>
          <th scope="col" className={head}>
            Item
          </th>
          {!compact && (
            <>
              <th scope="col" className={cn(head, "pl-4 text-right")}>
                Qty
              </th>
              <th scope="col" className={cn(head, "pl-4 text-right")}>
                Price
              </th>
            </>
          )}
          <th scope="col" className={cn(head, "pl-4 text-right")}>
            Amount
          </th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line, i) => {
          const computed =
            line.quantity !== null && line.unit_price !== null
              ? new Decimal(line.quantity).times(line.unit_price)
              : null;
          const off =
            computed !== null &&
            line.amount !== null &&
            computed.minus(line.amount).abs().greaterThan("0.01");
          const qty = line.quantity === null ? "–" : formatQuantity(line.quantity, currency);
          const price = line.unit_price === null ? "–" : formatAmount(line.unit_price, currency);
          return (
            <tr key={i} className="border-t border-divider align-top">
              <td className="py-2.5 font-medium">
                {line.description}
                {compact && (
                  <span className="num mt-0.5 block text-xs text-ink-muted">
                    {qty} × {price}
                  </span>
                )}
              </td>
              {!compact && (
                <>
                  <td className="num py-2.5 pl-4 text-right">{qty}</td>
                  <td className="num py-2.5 pl-4 text-right">{price}</td>
                </>
              )}
              <td className="num py-2.5 pl-4 text-right font-medium whitespace-nowrap">
                {line.amount === null ? "–" : formatAmount(line.amount, currency)}
                {off && (
                  <span className="block text-xs font-bold text-error-text">
                    should be {formatAmount(computed!.toFixed(2), currency)}
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
