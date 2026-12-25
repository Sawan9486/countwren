"use client";

import { IconAdjustmentsHorizontal, IconSearch } from "@tabler/icons-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateInput } from "@/components/ui/date-input";
import { inputClass, TextField } from "@/components/ui/field";
import { Popover } from "@/components/ui/popover";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { formatAmount } from "@/lib/format/money";
import type { DocumentFilter, FilterKey } from "@/lib/history/filter";

export interface Choices {
  clients: { id: string; name: string }[];
  suppliers: string[];
  currencies: string[];
}

const without = (filter: DocumentFilter, ...keys: FilterKey[]): DocumentFilter =>
  Object.fromEntries(
    Object.entries(filter).filter(([key]) => !keys.includes(key as FilterKey)),
  ) as DocumentFilter;

/** What is set right now, in words. The status isn't among them: the tabs show that. */
export function activeFilters(filter: DocumentFilter, { clients }: Choices) {
  const { client, supplier, currency, by, from, to, min, max, errors, warnings, q } = filter;
  const range = (a: string | undefined, b: string | undefined) =>
    a && b ? `${a} to ${b}` : a ? `from ${a}` : `up to ${b}`;
  const day = (iso?: string) => iso && formatDate(iso);
  const sum = (amount?: string) => amount && formatAmount(amount, currency ?? null);
  const active: { key: string; label: string; without: DocumentFilter }[] = [];
  const add = (label: string, ...keys: FilterKey[]) =>
    active.push({ key: keys[0]!, label, without: without(filter, ...keys) });
  if (q) add(`"${q}"`, "q");
  if (client)
    add(
      client === "none"
        ? "No client"
        : (clients.find(({ id }) => id === client)?.name ?? "Unknown client"),
      "client",
    );
  if (supplier) add(supplier, "supplier");
  if (currency) add(currency, "currency");
  if (from || to)
    add(
      `${by === "received" ? "Received" : "Dated"} ${range(day(from), day(to))}`,
      "from",
      "to",
      "by",
    );
  if (min || max) add(`Total ${range(sum(min), sum(max))}`, "min", "max");
  if (errors) add("Has errors", "errors");
  if (warnings) add("Has warnings", "warnings");
  return active;
}

export function SearchBox({
  value,
  onSearch,
}: {
  value: string;
  onSearch: (text: string) => void;
}) {
  return (
    <form
      role="search"
      className="relative min-w-0 flex-1 sm:max-w-80"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(String(new FormData(event.currentTarget).get("q") ?? "").trim());
      }}
    >
      <IconSearch
        size={18}
        stroke={2}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-primary"
      />
      <input
        type="search"
        name="q"
        aria-label="Search supplier, number or line"
        placeholder="Supplier, number or line"
        maxLength={100}
        defaultValue={value}
        className={cn(inputClass({}), "pl-10")}
      />
    </form>
  );
}

const ANY = "any";
/** A total such as "1,000" or "99.50" as the address wants it. Null when it isn't an amount. */
function amountOf(text: string): string | null {
  const plain = text.replace(/[,\s]/g, "");
  return /^\d{1,12}(\.\d{1,2})?$/.test(plain) ? plain : null;
}

/** All filters in one panel. Nothing changes until "Show documents". */
export function FilterButton({
  filter,
  choices,
  onApply,
}: {
  filter: DocumentFilter;
  choices: Choices;
  onApply: (filter: DocumentFilter) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      label="Filters"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button variant="white" className="px-4">
          <IconAdjustmentsHorizontal size={18} stroke={2} aria-hidden="true" />
          Filters
        </Button>
      }
    >
      <Panel
        filter={filter}
        choices={choices}
        onApply={(next) => {
          setOpen(false);
          onApply(next);
        }}
      />
    </Popover>
  );
}

function Panel({
  filter,
  choices,
  onApply,
}: {
  filter: DocumentFilter;
  choices: Choices;
  onApply: (filter: DocumentFilter) => void;
}) {
  const [draft, setDraft] = useState(filter);
  const [amounts, setAmounts] = useState({ min: filter.min ?? "", max: filter.max ?? "" });
  const [refused, setRefused] = useState<"min" | "max" | null>(null);
  const set = (key: FilterKey, value: string | null) =>
    setDraft((now) => ({ ...without(now, key), ...(value && { [key]: value }) }));
  const pick = (key: FilterKey) => ({
    value: draft[key] ?? ANY,
    onChange: (value: string) => set(key, value === ANY ? null : value),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = without(draft, "min", "max");
    for (const key of ["min", "max"] as const) {
      if (amounts[key].trim() === "") continue;
      const amount = amountOf(amounts[key]);
      if (!amount) return setRefused(key);
      next[key] = amount;
    }
    onApply(next.from || next.to ? next : without(next, "by"));
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-x-3 gap-y-3.5">
      <Select
        label="Client"
        className="col-span-2"
        options={[
          { value: ANY, label: "All clients" },
          ...choices.clients.map(({ id, name }) => ({ value: id, label: name })),
          { value: "none", label: "No client" },
        ]}
        {...pick("client")}
      />
      <Select
        label="Supplier"
        className="col-span-2"
        options={[
          { value: ANY, label: "All suppliers" },
          ...choices.suppliers.map((name) => ({ value: name, label: name })),
        ]}
        {...pick("supplier")}
      />
      <Select
        label="Currency"
        options={[
          { value: ANY, label: "All" },
          ...choices.currencies.map((code) => ({ value: code, label: code })),
        ]}
        {...pick("currency")}
      />
      <Select
        label="Date"
        options={[
          { value: ANY, label: "Invoice" },
          { value: "received", label: "Received" },
        ]}
        {...pick("by")}
      />
      {(["from", "to"] as const).map((key) => (
        <DateInput
          key={key}
          label={key === "from" ? "From" : "To"}
          country="GB"
          placeholder="Any date"
          value={draft[key] ?? null}
          onChange={(value) => set(key, value)}
        />
      ))}
      {(["min", "max"] as const).map((key) => (
        <TextField
          key={key}
          mono
          label={key === "min" ? "Total from" : "Total up to"}
          inputMode="decimal"
          placeholder="Any amount"
          value={amounts[key]}
          error={refused === key ? "Type an amount like 99.50." : undefined}
          onChange={(event) => {
            setRefused(null);
            setAmounts({ ...amounts, [key]: event.target.value });
          }}
        />
      ))}
      {(["errors", "warnings"] as const).map((key) => (
        <Checkbox
          key={key}
          label={key === "errors" ? "Has errors" : "Has warnings"}
          checked={draft[key] === "1"}
          onChange={(event) => set(key, event.target.checked ? "1" : null)}
        />
      ))}
      <Button type="submit" className="col-span-2">
        Show documents
      </Button>
    </form>
  );
}
