"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Checkbox } from "./checkbox";
import { Skeleton } from "./skeleton";

export interface Column<Row> {
  key: string;
  header: string;
  /** Amounts and counts: right-aligned, in the figures font. */
  numeric?: boolean;
  mono?: boolean;
  cell: (row: Row) => ReactNode;
}

export interface DataTableProps<Row> {
  caption: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  rowName?: (row: Row) => string;
  selected?: ReadonlySet<string>;
  onSelect?: (selected: Set<string>) => void;
  footer?: ReactNode;
  empty?: ReactNode;
  loading?: boolean;
}

export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  rowName = rowKey,
  selected,
  onSelect,
  footer,
  empty,
  loading,
}: DataTableProps<Row>) {
  const selectable = selected !== undefined && onSelect !== undefined;
  const all = selectable && rows.length > 0 && rows.every((row) => selected.has(rowKey(row)));

  function toggle(key: string) {
    const next = new Set(selected);
    if (!next.delete(key)) next.add(key);
    onSelect?.(next);
  }

  if (!loading && rows.length === 0) return <div className="rounded-card bg-surface">{empty}</div>;

  return (
    <div
      className="overflow-x-auto rounded-card bg-surface"
      tabIndex={0}
      role="region"
      aria-label={caption}
      aria-busy={loading || undefined}
    >
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-divider text-label text-ink-muted">
            {selectable && (
              <th scope="col" className="w-12 py-1 pl-4">
                <Checkbox
                  label="Select all"
                  hideLabel
                  checked={all}
                  onChange={() => onSelect(all ? new Set() : new Set(rows.map(rowKey)))}
                />
              </th>
            )}
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  "px-4 py-3 font-semibold whitespace-nowrap",
                  column.numeric && "text-right",
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading
            ? [0, 1, 2, 3].map((row) => (
                <tr key={row} className="h-12 border-b border-divider last:border-0">
                  {columns.map((column) => (
                    <td key={column.key} className="px-4">
                      <Skeleton className={cn("h-3.5 w-3/4", column.numeric && "ml-auto")} />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => {
                const key = rowKey(row);
                const on = selectable && selected.has(key);
                return (
                  <tr
                    key={key}
                    className={cn(
                      "h-12 border-b border-divider last:border-0",
                      on ? "bg-primary-wash" : "hover:bg-canvas",
                    )}
                  >
                    {selectable && (
                      <td className="pl-4">
                        <Checkbox
                          label={`Select ${rowName(row)}`}
                          hideLabel
                          checked={on}
                          onChange={() => toggle(key)}
                        />
                      </td>
                    )}
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn(
                          "px-4 whitespace-nowrap",
                          (column.numeric || column.mono) && "num font-medium",
                          column.numeric && "text-right",
                        )}
                      >
                        {column.cell(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
        </tbody>
        {footer && !loading && <tfoot className="bg-canvas/60 font-bold">{footer}</tfoot>}
      </table>
    </div>
  );
}
