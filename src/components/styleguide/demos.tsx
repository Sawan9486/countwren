"use client";

import { useState, type ReactNode } from "react";
import { statusBadge, type DocumentStatus } from "@/components/inbox/status";
import { EMPTY_LINE, LinesEditor, type Line } from "@/components/review/lines-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type Column } from "@/components/ui/data-table";
import { DateInput } from "@/components/ui/date-input";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { MoneyInput } from "@/components/ui/money-input";
import { MenuItem, Popover } from "@/components/ui/popover";
import { RadioCards } from "@/components/ui/radio-cards";
import { Select } from "@/components/ui/select";
import { TabList, TabPanel, Tabs } from "@/components/ui/tabs";
import { Toast, ToastRegion } from "@/components/ui/toast";
import { formatDate } from "@/lib/format/dates";
import { formatAmount, formatMoney } from "@/lib/format/money";
import { FIRMS } from "@/lib/samples/firms";
import type { CheckedDocument } from "@/lib/validation";
import { lineAmount } from "@/lib/validation/rules/line-amount";

interface Row {
  ref: string;
  supplier: string;
  number: string;
  date: string;
  currency: string;
  total: string;
  status: DocumentStatus;
}

const ROWS: Row[] = [
  [
    "D-0008",
    FIRMS.stationer.name,
    `${FIRMS.stationer.code}-24117`,
    "2026-10-30",
    "GBP",
    "291.44",
    "exported",
  ],
  ["D-0010", FIRMS.clay.name, `${FIRMS.clay.code}-50973`, "2026-11-10", "GBP", "561.39", "ready"],
  ["D-0002", FIRMS.packaging.name, "2026-0917", "2026-10-28", "USD", "473.24", "ready"],
  [
    "D-0014",
    FIRMS.printer.name,
    `${FIRMS.printer.code}/26-27/0412`,
    "2026-11-06",
    "INR",
    "11918.00",
    "ready",
  ],
  [
    "D-0018",
    FIRMS.fabrics.name,
    `${FIRMS.fabrics.code}/1127/26-27`,
    "2026-11-16",
    "INR",
    "122168.00",
    "needs_review",
  ],
].map(([ref, supplier, number, date, currency, total, status]) => ({
  ref: ref!,
  supplier: supplier!,
  number: number!,
  date: date!,
  currency: currency!,
  total: total!,
  status: status as DocumentStatus,
}));

const COLUMNS: Column<Row>[] = [
  { key: "supplier", header: "Supplier", cell: (row) => <b>{row.supplier}</b> },
  { key: "number", header: "Number", mono: true, cell: (row) => row.number },
  { key: "date", header: "Invoice date", mono: true, cell: (row) => formatDate(row.date) },
  {
    key: "total",
    header: "Total",
    numeric: true,
    cell: (row) => formatMoney(row.total, row.currency),
  },
  {
    key: "status",
    header: "Status",
    cell: (row) => {
      const { tone, label } = statusBadge(row.status);
      return <Badge tone={tone}>{label}</Badge>;
    },
  },
];

// From the rows above: 291.44 + 561.39, 473.24, and 11,918.00 + 1,22,168.00.
const TOTALS = [
  ["GBP", "852.83"],
  ["USD", "473.24"],
  ["INR", "134086.00"],
] as const;

export function TableDemo() {
  const [selected, setSelected] = useState<Set<string>>(new Set(["D-0010", "D-0002"]));
  const [filters, setFilters] = useState([
    { key: "from", label: "From 28 Oct 2026" },
    { key: "clean", label: "No errors" },
  ]);
  return (
    <div className="space-y-4">
      <FilterBar
        filters={filters}
        onRemove={(key) => setFilters(filters.filter((filter) => filter.key !== key))}
        onClear={() => setFilters([])}
      />
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-primary py-2.5 pr-2.5 pl-5 text-on-primary">
          <span className="font-bold">{selected.size} selected</span>
          <Button variant="white" size="sm">
            Export these
          </Button>
        </div>
      )}
      <DataTable
        caption="Documents"
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.ref}
        rowName={(row) => row.supplier}
        selected={selected}
        onSelect={setSelected}
        footer={TOTALS.map(([currency, total]) => (
          <tr key={currency} className="border-t border-divider">
            <td />
            <th scope="row" colSpan={3} className="px-4 py-2.5 text-left">
              Total in {currency}
            </th>
            <td className="num px-4 text-right">{formatAmount(total, currency)}</td>
            <td />
          </tr>
        ))}
      />
    </div>
  );
}

export function TableStates() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <DataTable
        caption="Loading"
        columns={COLUMNS.slice(0, 4)}
        rows={[]}
        rowKey={() => ""}
        loading
      />
      <DataTable
        caption="Empty"
        columns={COLUMNS}
        rows={[]}
        rowKey={() => ""}
        empty={
          <EmptyState
            title="No documents match these filters"
            action={
              <Button variant="quiet" size="sm">
                Clear filters
              </Button>
            }
          />
        }
      />
    </div>
  );
}

export function InputDemo() {
  const [amount, setAmount] = useState<string | null>("122168.00");
  const [date, setDate] = useState<string | null>("2026-11-04");
  const [currency, setCurrency] = useState("INR");
  const [read, setRead] = useState(true);
  return (
    <>
      <MoneyInput
        label="Money: try 1,22,168.00 or 1.070,00"
        value={amount}
        currency={currency}
        onChange={setAmount}
      />
      <Select
        label="Select"
        value={currency}
        onChange={setCurrency}
        options={[
          { value: "GBP", label: "British pound" },
          { value: "USD", label: "US dollar" },
          { value: "INR", label: "Indian rupee" },
        ]}
      />
      <DateInput label="Date, country known (India)" value={date} country="IN" onChange={setDate} />
      <DateInput
        label="Date, country unknown"
        value={null}
        country={null}
        initialDraft="04/11/2026"
        hint="4 Nov or 11 Apr? Choose one."
      />
      <Checkbox
        label="Mark as exported"
        checked={read}
        onChange={(event) => setRead(event.target.checked)}
      />
      <Checkbox label="Can't be changed" checked disabled onChange={() => {}} />
    </>
  );
}

export function OverlayDemo() {
  const [toasts, setToasts] = useState<{ id: number; tone: "success" | "error"; text: string }[]>(
    [],
  );
  const add = (tone: "success" | "error", text: string) =>
    setToasts((all) => [...all, { id: Date.now(), tone, text }]);
  return (
    <div className="flex flex-wrap gap-3">
      <Dialog
        trigger={<Button variant="quiet">Open a dialog</Button>}
        title="Reject this document?"
        description="It leaves the inbox. You can bring it back from History."
        actions={
          <>
            <DialogClose asChild>
              <Button variant="quiet">Keep it</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button variant="danger">Reject it</Button>
            </DialogClose>
          </>
        }
      />
      <Popover label="Example" trigger={<Button variant="quiet">Open a popover</Button>}>
        <p>A popover holds one short explanation or a few actions.</p>
      </Popover>
      <Button
        variant="quiet"
        onClick={() => add("success", "Exported 6 documents to XLSX. Marked as exported.")}
      >
        Show a toast
      </Button>
      <Button variant="quiet" onClick={() => add("error", "The export didn't finish. Try again.")}>
        Show an error toast
      </Button>
      <ToastRegion>
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            tone={toast.tone}
            onClose={() => setToasts((all) => all.filter((other) => other.id !== toast.id))}
          >
            {toast.text}
          </Toast>
        ))}
      </ToastRegion>
    </div>
  );
}

export function TabsDemo() {
  return (
    <Tabs defaultValue="review">
      <TabList
        label="Status"
        items={[
          { value: "review", label: "Needs review", count: 8 },
          { value: "ready", label: "Ready", count: 7 },
          { value: "exported", label: "Exported", count: 3 },
        ]}
      />
      {["review", "ready", "exported"].map((value) => (
        <TabPanel key={value} value={value} className="sr-only">
          {value}
        </TabPanel>
      ))}
    </Tabs>
  );
}

const MOTIONS: { name: string; note: string; run: string; from: ReactNode }[] = [
  {
    name: "Badge change",
    note: "150 ms, ease-out",
    run: "fade 150ms ease-out",
    from: <Badge tone="success">All checks pass</Badge>,
  },
  {
    name: "Problem appears",
    note: "180 ms, ease-out",
    run: "rise 180ms ease-out",
    from: <Badge tone="error">$63.00 off</Badge>,
  },
  {
    name: "Toast",
    note: "150 ms, 4 px rise",
    run: "rise 150ms ease-out",
    from: <Badge tone="blue">Exported 6 documents</Badge>,
  },
];

export function MotionDemo() {
  const [runs, setRuns] = useState<Record<string, number>>({});
  return (
    <ul className="grid gap-3 md:grid-cols-3">
      {MOTIONS.map(({ name, note, run, from }) => (
        <li key={name} className="rounded-card bg-surface p-4">
          <div className="flex items-center justify-between gap-3">
            <b>{name}</b>
            <Button
              variant="quiet"
              size="sm"
              aria-label={`Replay: ${name}`}
              onClick={() => setRuns({ ...runs, [name]: (runs[name] ?? 0) + 1 })}
            >
              Replay
            </Button>
          </div>
          <p className="mt-0.5 text-label text-ink-muted">{note}</p>
          <div key={runs[name] ?? 0} className="mt-4" style={{ animation: run }}>
            {from}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** The grid at both widths, with one line that doesn't multiply out. Nothing is saved. */
export function LinesDemo({
  lines: initial,
}: {
  lines: Pick<Line, "description" | "quantity" | "unit_price" | "amount">[];
}) {
  const [lines, setLines] = useState<Line[]>(() =>
    initial.map((line) => ({ ...EMPTY_LINE, ...line })),
  );
  const flags = lineAmount({ line_items: lines, currency: "USD" } as CheckedDocument, {
    today: "2026-11-24",
    findDuplicate: () => null,
  }).map((flag) => ({ ...flag, related: null }));
  const grid = { lines, flags, currency: "USD", onChange: setLines, onPreview: () => {} };
  return (
    <div className="space-y-8">
      <div className="max-md:hidden">
        <LinesEditor {...grid} wide />
      </div>
      <div className="max-w-90">
        <LinesEditor {...grid} />
      </div>
    </div>
  );
}

/** The file choice of the export dialog, and a small menu like the one that sets the client. */
export function ChoicesDemo() {
  const [format, setFormat] = useState("xlsx");
  const [client, setClient] = useState("Choose client");
  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <RadioCards
        label="Format"
        value={format}
        onChange={setFormat}
        options={[
          { value: "xlsx", title: "Excel", note: "Two sheets: documents and line items" },
          { value: "csv", title: "CSV, documents", note: "One row for each document" },
        ]}
      />
      <Popover
        compact
        align="start"
        label="Clients"
        trigger={<Button variant="quiet">{client}</Button>}
      >
        {["Pemberton Joinery", "Halden Studio"].map((name) => (
          <MenuItem key={name} onClick={() => setClient(name)}>
            {name}
          </MenuItem>
        ))}
      </Popover>
    </div>
  );
}
