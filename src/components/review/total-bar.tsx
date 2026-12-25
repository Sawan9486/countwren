import { formatMoney } from "@/lib/format/money";

export function TotalBar({
  label = "Total",
  value,
  currency,
}: {
  label?: string;
  value: string | null;
  currency: string | null;
}) {
  return (
    <p className="flex items-center justify-between gap-4 rounded-doc bg-canvas px-4 py-3 font-bold">
      {label}
      <span className="num text-total">
        {value === null ? "Not printed" : formatMoney(value, currency)}
      </span>
    </p>
  );
}
