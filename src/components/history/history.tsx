"use client";

import { IconDownload, IconX } from "@tabler/icons-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ExportDialog, type Wanted } from "@/components/exports/export-dialog";
import { statusBadge } from "@/components/inbox/status";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass, IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { cn } from "@/lib/cn";
import { formatDate, formatShortDate } from "@/lib/format/dates";
import { formatAmount, formatMoney } from "@/lib/format/money";
import { historyHref, type DocumentFilter, type Tab } from "@/lib/history/filter";
import type { HistoryRow, loadHistory } from "@/lib/history/query";
import { activeFilters, FilterButton, SearchBox, type Choices } from "./filters";

const TAB_NAMES: Record<Tab, string> = {
  all: "All",
  check: "To check",
  ready: "Ready",
  exported: "Exported",
  rejected: "Rejected",
};

const nameOf = (row: HistoryRow) => row.supplier ?? row.filename;
const isApproved = (row: HistoryRow) => row.status === "ready" || row.status === "exported";
const statusOf = ({ status }: HistoryRow) =>
  status === "needs_review" ? { tone: "blue" as const, label: "To check" } : statusBadge(status);

function Problems({ row }: { row: HistoryRow }) {
  const { errors, warnings } = row;
  if (errors + warnings === 0) return <span className="text-ink-muted">None</span>;
  return (
    <span className="flex gap-1.5">
      {errors > 0 && <Badge tone="error">{`${errors} ${errors === 1 ? "error" : "errors"}`}</Badge>}
      {warnings > 0 && (
        <Badge tone="warning">{`${warnings} ${warnings === 1 ? "warning" : "warnings"}`}</Badge>
      )}
    </span>
  );
}

const COLUMNS: Column<HistoryRow>[] = [
  { key: "received", header: "Received", mono: true, cell: (row) => formatDate(row.received) },
  {
    key: "supplier",
    header: "Supplier",
    cell: (row) => (
      <Link
        href={`/app/documents/${row.id}`}
        className="block max-w-64 truncate font-bold text-primary underline-offset-4 hover:underline"
      >
        {nameOf(row)}
      </Link>
    ),
  },
  { key: "number", header: "Number", mono: true, cell: (row) => row.number ?? "" },
  {
    key: "client",
    header: "Client",
    cell: (row) => row.client ?? <span className="text-ink-muted">No client</span>,
  },
  {
    key: "issued",
    header: "Dated",
    mono: true,
    cell: (row) => (row.issueDate ? formatDate(row.issueDate) : ""),
  },
  { key: "currency", header: "Currency", mono: true, cell: (row) => row.currency ?? "" },
  {
    key: "total",
    header: "Total",
    numeric: true,
    cell: (row) => (row.total === null ? "" : formatAmount(row.total, row.currency)),
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => {
      const { tone, label } = statusOf(row);
      return <Badge tone={tone}>{label}</Badge>;
    },
  },
  { key: "problems", header: "Problems", cell: (row) => <Problems row={row} /> },
];

type Data = Omit<Awaited<ReturnType<typeof loadHistory>>, "suppliers" | "currencies">;

export interface HistoryProps extends Data {
  filter: DocumentFilter;
  choices: Choices;
  /** Whether this is the first page. */
  first: boolean;
}

export function History({ rows, next, counts, totals, filter, choices, first }: HistoryProps) {
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [exporting, setExporting] = useState<{ wanted: Wanted; count: number; approved: number }>();

  const go = (to: DocumentFilter) => {
    setSelected(new Set());
    startLoading(() => router.push(historyHref(to), { scroll: false }));
  };
  const active = activeFilters(filter, choices);
  const tab: Tab = filter.status ?? "all";
  const listed = counts[tab];
  // A document can leave the list while it is selected.
  const chosen = rows.filter((row) => selected.has(row.id));
  const toggle = (id: string) => {
    const now = new Set(selected);
    if (!now.delete(id)) now.add(id);
    setSelected(now);
  };
  const clearAll = historyHref(filter.status ? { status: filter.status } : {});

  const empty = (
    <EmptyState
      title={active.length > 0 ? "No documents match these filters" : "Nothing here yet"}
      action={
        <Link
          href={active.length > 0 ? clearAll : "/app"}
          className={buttonClass({ variant: "quiet", size: "sm" })}
        >
          {active.length > 0 ? "Clear filters" : "Go to the inbox"}
        </Link>
      }
    />
  );

  return (
    <>
      <nav aria-label="Status" className="max-w-full overflow-x-auto rounded-full">
        <ul className="inline-flex gap-1 rounded-full bg-primary-wash p-1">
          {(Object.keys(TAB_NAMES) as Tab[]).map((key) => (
            <li key={key}>
              <Link
                href={historyHref({ ...filter, status: key === "all" ? undefined : key })}
                scroll={false}
                aria-current={key === tab ? "page" : undefined}
                onClick={() => setSelected(new Set())}
                className={cn(
                  "inline-flex min-h-9 items-center gap-2 rounded-full px-4 font-bold whitespace-nowrap focus-visible:-outline-offset-2 pointer-coarse:min-h-11",
                  key === tab ? "bg-surface text-primary" : "text-ink-muted hover:text-primary",
                )}
              >
                {TAB_NAMES[key]}
                <span className="num text-xs">{counts[key]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <SearchBox
          key={filter.q ?? ""}
          value={filter.q ?? ""}
          onSearch={(q) => go({ ...filter, q: q || undefined })}
        />
        <FilterButton filter={filter} choices={choices} onApply={go} />
        <Button
          variant="quiet"
          className="max-sm:w-full sm:ml-auto"
          disabled={listed === 0}
          onClick={() =>
            setExporting({
              wanted: { filter },
              count: listed,
              approved:
                tab === "all"
                  ? counts.ready + counts.exported
                  : tab === "ready" || tab === "exported"
                    ? listed
                    : 0,
            })
          }
        >
          <IconDownload size={18} stroke={2} aria-hidden="true" />
          Export this list
        </Button>
      </div>
      {active.length > 0 && (
        <div className="mt-3">
          <FilterBar
            filters={active}
            onRemove={(key) => go(active.find((one) => one.key === key)!.without)}
            onClear={() => go({ status: filter.status })}
          />
        </div>
      )}

      <div
        aria-busy={loading || undefined}
        className={cn("mt-4 transition-opacity duration-150", loading && "opacity-60")}
      >
        {rows.length === 0 ? (
          <div className="rounded-card bg-surface">{empty}</div>
        ) : (
          <>
            <div className="hidden lg:block">
              <DataTable
                caption="Documents"
                columns={COLUMNS}
                rows={rows}
                rowKey={(row) => row.id}
                rowName={(row) => `${nameOf(row)}, ${row.ref}`}
                selected={selected}
                onSelect={setSelected}
              />
            </div>
            <ul className="divide-y divide-divider rounded-card bg-surface lg:hidden">
              {rows.map((row) => (
                <PhoneRow
                  key={row.id}
                  row={row}
                  selected={selected.has(row.id)}
                  onToggle={() => toggle(row.id)}
                />
              ))}
            </ul>
          </>
        )}
      </div>

      {totals.length > 0 && (
        <section aria-label="Totals" className="mt-4">
          <h2 className="text-md">Totals of this list</h2>
          <dl className="mt-2 flex flex-wrap gap-2.5">
            {totals.map(({ currency, count, total }) => (
              <div
                key={currency ?? ""}
                className="flex-1 rounded-card bg-surface px-4 py-3 sm:max-w-64"
              >
                <dt className="text-label text-ink-muted">
                  {currency ?? "No currency"}, {count} {count === 1 ? "document" : "documents"}
                </dt>
                <dd className="num mt-0.5 text-total font-bold">{formatMoney(total, currency)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {(next || !first) && (
        <nav aria-label="Pages" className="mt-4 flex gap-2.5">
          {!first && (
            <Link href={historyHref(filter)} className={buttonClass({ variant: "quiet" })}>
              Newest
            </Link>
          )}
          {next && (
            <Link href={historyHref(filter, next)} className={buttonClass({ variant: "quiet" })}>
              Older documents
            </Link>
          )}
        </nav>
      )}

      {chosen.length > 0 && (
        <div
          role="region"
          aria-label="Selected documents"
          className="sticky bottom-20 z-20 mt-4 flex animate-[rise_220ms_ease-out] items-center gap-3 rounded-full bg-primary py-2 pr-2 pl-5 text-on-primary md:bottom-4 md:max-w-lg"
        >
          <p className="flex-1 font-bold">
            <span className="num">{chosen.length}</span> selected
          </p>
          <Button
            variant="white"
            onClick={() =>
              setExporting({
                wanted: { documentIds: chosen.map((row) => row.id) },
                count: chosen.length,
                approved: chosen.filter(isApproved).length,
              })
            }
          >
            Export
          </Button>
          <IconButton
            label="Clear the selection"
            className="focus-on-primary"
            onClick={() => setSelected(new Set())}
          >
            <IconX size={18} stroke={2.2} />
          </IconButton>
        </div>
      )}
      <ExportDialog
        wanted={exporting?.wanted ?? null}
        count={exporting?.count ?? 0}
        approved={exporting?.approved ?? 0}
        onClose={() => setExporting(undefined)}
        onExported={() => setSelected(new Set())}
      />
    </>
  );
}

/** Two lines instead of a table row, where a table doesn't fit. */
function PhoneRow({
  row,
  selected,
  onToggle,
}: {
  row: HistoryRow;
  selected: boolean;
  onToggle: () => void;
}) {
  const { tone, label } = statusOf(row);
  return (
    <li
      className={cn(
        "flex items-center gap-2.5 pl-3.5 first:rounded-t-card last:rounded-b-card",
        selected && "bg-primary-wash",
      )}
    >
      <Checkbox
        label={`Select ${nameOf(row)}, ${row.ref}`}
        hideLabel
        checked={selected}
        onChange={onToggle}
      />
      <Link href={`/app/documents/${row.id}`} className="min-w-0 flex-1 rounded-card py-3 pr-4">
        <span className="flex items-baseline justify-between gap-3 font-bold">
          <span className="wrap-anywhere">{nameOf(row)}</span>
          {row.total !== null && (
            <span className="num shrink-0">{formatMoney(row.total, row.currency)}</span>
          )}
        </span>
        <span className="mt-1 flex items-center justify-between gap-3 text-label text-ink-muted">
          <span className="truncate">
            {row.number && <span className="num">{row.number}</span>}
            {row.number && row.issueDate && ", "}
            {row.issueDate && formatShortDate(row.issueDate)}
          </span>
          <Badge tone={tone}>{label}</Badge>
        </span>
      </Link>
    </li>
  );
}
