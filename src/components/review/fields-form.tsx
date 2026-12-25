"use client";

import { IconChevronDown, IconPlus, IconTrash } from "@tabler/icons-react";
import { useId, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateInput } from "@/components/ui/date-input";
import { TextField } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";
import { editAt, noteFor, type ShownFlag } from "@/lib/review/problems";
import type { Edit, Values } from "@/lib/review/values";
import type { CheckedDocument } from "@/lib/validation";
import { parseAmount } from "@/lib/validation/money";

const CURRENCIES = { USD: "US dollar", GBP: "Pound sterling", INR: "Indian rupee", EUR: "Euro" };
const COUNTRIES = { US: "United States", GB: "United Kingdom", IN: "India" };
const TYPES = {
  invoice: "Invoice",
  receipt: "Receipt",
  credit_note: "Credit note",
  other: "Something else",
};

/** The choices, with the value it has now even if that isn't one of ours. */
const choices = (known: Record<string, string>, now: string | null) => [
  ...Object.entries(known).map(([value, label]) => ({ value, label })),
  ...(now && !(now in known) ? [{ value: now, label: now }] : []),
];

const taxName = (country: string | null) =>
  country === "GB" ? "VAT" : country === "US" ? "Sales tax" : country === "IN" ? "GST" : "Tax";

type MoneyKey =
  "discount_total" | "shipping_total" | "rounding_adjustment" | "amount_paid" | "amount_due";
const EXTRAS: [MoneyKey, string][] = [
  ["discount_total", "Discount"],
  ["shipping_total", "Shipping"],
  ["rounding_adjustment", "Rounding"],
  ["amount_paid", "Already paid"],
  ["amount_due", "Amount due"],
];

export interface FormProps {
  values: Values;
  checked: CheckedDocument;
  flags: readonly ShownFlag[];
  edited: readonly string[];
  readOnly?: boolean;
  onChange: (edit: Edit) => void;
  onPreview: (edit: Edit | null) => void;
}

/** The connections between one value and its input. */
function useBinding({ values, checked, flags, edited, onChange, onPreview, readOnly }: FormProps) {
  const at = (path: string) => {
    const { error, warning } = noteFor(path, flags, checked);
    return {
      "data-field": path,
      edited: edited.includes(path),
      error,
      lowConfidence: warning,
    };
  };
  return {
    text: (path: string, value: string | null) => ({
      ...at(path),
      value,
      readOnly,
      onDone: (next: string | null) => onChange(editAt(values, path, next)),
      onTyping: (next: string | null | undefined) =>
        onPreview(next === undefined ? null : editAt(values, path, next)),
    }),
    money: (path: string, value: string | null) => ({
      ...at(path),
      value,
      readOnly,
      currency: values.currency,
      onChange: (next: string | null) => onChange(editAt(values, path, next)),
      onPreview: (next: string | null | undefined) =>
        onPreview(next === undefined ? null : editAt(values, path, next)),
    }),
    choice: (path: string, value: string | null) => ({
      ...at(path),
      value: value ?? "",
      disabled: readOnly,
      onChange: (next: string) => onChange(editAt(values, path, next)),
    }),
  };
}

/** The values most people need, in the order they are on an invoice. */
export function FieldsForm(props: FormProps) {
  const { values, readOnly, onChange } = props;
  const bind = useBinding(props);
  const country = values.supplier.country;
  return (
    <fieldset className="grid grid-cols-2 gap-x-3 gap-y-3.5">
      <legend className="sr-only">Invoice details</legend>
      <DraftField
        label="Supplier"
        className="col-span-2"
        {...bind.text("supplier.name", values.supplier.name)}
      />
      <DraftField
        label="Invoice number"
        mono
        {...bind.text("invoice_number", values.invoice_number)}
      />
      <Select
        label="Currency"
        options={choices(CURRENCIES, values.currency)}
        {...bind.choice("currency", values.currency)}
      />
      <DateInput
        label="Invoice date"
        country={country}
        {...dateProps(bind.text("issue_date", values.issue_date))}
      />
      <DateInput
        label="Due date"
        country={country}
        {...dateProps(bind.text("due_date", values.due_date))}
      />
      <MoneyInput label="Subtotal" {...bind.money("subtotal", values.subtotal)} />
      <MoneyInput label={taxName(country)} {...bind.money("tax_total", values.tax_total)} />
      {EXTRAS.filter(([key]) => values[key] !== null || props.edited.includes(key)).map(
        ([key, label]) => (
          <MoneyInput key={key} label={label} {...bind.money(key, values[key])} />
        ),
      )}
      <TotalInput {...bind.money("total", values.total)} />
      {values.amounts_include_tax && !readOnly && (
        <p className="col-span-2 text-label text-ink-muted">
          Prices on this document include tax.{" "}
          <button
            type="button"
            className="font-semibold text-primary underline underline-offset-4 pointer-coarse:min-h-11"
            onClick={() => onChange({ amounts_include_tax: false })}
          >
            They don&apos;t
          </button>
        </p>
      )}
    </fieldset>
  );
}

const MORE = ["document_type", "supplier.", "buyer.", "tax_lines", "payment_terms"];
const isInMore = (field: string) =>
  field !== "supplier.name" && MORE.some((start) => field.startsWith(start));

/** Everything else, folded away until it is needed or something in it is flagged. */
export function MoreFields({
  wanted,
  ...props
}: FormProps & {
  /** The field somebody asked to see. A new object each time, so asking twice works. */
  wanted?: { field: string } | null;
}) {
  const { values, flags, onChange, onPreview, readOnly } = props;
  const bind = useBinding(props);
  const flagged = flags.some((flag) => flag.fields.some(isInMore));
  const [toggled, setToggled] = useState<boolean | null>(null);
  const missing = EXTRAS.filter(([key]) => values[key] === null && !props.edited.includes(key));
  const [answered, setAnswered] = useState(wanted);
  if (wanted !== answered) {
    setAnswered(wanted);
    if (wanted && (isInMore(wanted.field) || missing.some(([key]) => key === wanted.field)))
      setToggled(true);
  }
  const isOpen = toggled ?? flagged;
  const id = useId();
  const setTax = (tax_lines: Values["tax_lines"]) => onChange({ tax_lines });

  return (
    <div className="mt-5">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setToggled(!isOpen)}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left font-bold hover:text-primary"
      >
        More details
        <IconChevronDown
          size={18}
          stroke={2}
          aria-hidden="true"
          className={cn("text-primary transition-transform duration-150", isOpen && "rotate-180")}
        />
      </button>
      <div id={id} hidden={!isOpen} className="space-y-5 pt-2">
        <fieldset className="grid grid-cols-2 gap-x-3 gap-y-3.5">
          <legend className="mb-2 font-bold">Supplier</legend>
          <DraftField
            label="Address"
            className="col-span-2"
            {...bind.text("supplier.address", values.supplier.address)}
          />
          <DraftField
            label="Tax number"
            mono
            {...bind.text("supplier.tax_id", values.supplier.tax_id)}
          />
          <Select
            label="Country"
            options={choices(COUNTRIES, values.supplier.country)}
            {...bind.choice("supplier.country", values.supplier.country)}
          />
        </fieldset>
        <fieldset className="grid grid-cols-2 gap-x-3 gap-y-3.5">
          <legend className="mb-2 font-bold">Buyer</legend>
          <DraftField label="Name" {...bind.text("buyer.name", values.buyer.name)} />
          <DraftField label="Tax number" mono {...bind.text("buyer.tax_id", values.buyer.tax_id)} />
        </fieldset>
        <fieldset className="grid grid-cols-2 gap-x-3 gap-y-3.5">
          <legend className="mb-2 font-bold">Document</legend>
          <Select
            label="Type"
            options={choices(TYPES, null)}
            {...bind.choice("document_type", values.document_type)}
          />
          <DraftField label="Payment terms" {...bind.text("payment_terms", values.payment_terms)} />
          {missing.map(([key, label]) => (
            <MoneyInput key={key} label={label} {...bind.money(key, values[key])} />
          ))}
          <div className="col-span-2">
            <Checkbox
              label="Prices include tax"
              checked={values.amounts_include_tax}
              disabled={readOnly}
              onChange={(event) => onChange({ amounts_include_tax: event.target.checked })}
            />
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-bold">Tax lines</legend>
          <ul className="space-y-4">
            {values.tax_lines.map((line, i) => (
              <li key={i} className="grid grid-cols-2 gap-x-3 gap-y-3 border-t border-divider pt-3">
                <div className="col-span-2 flex items-end gap-2">
                  <DraftField
                    label={`Tax ${i + 1}`}
                    className="flex-1"
                    {...bind.text(`tax_lines.${i}.label`, line.label)}
                    onDone={(next) => onChange(editAt(values, `tax_lines.${i}.label`, next ?? ""))}
                    onTyping={() => onPreview(null)}
                  />
                  {!readOnly && (
                    <IconButton
                      label={`Remove tax ${i + 1}`}
                      className="mb-1"
                      onClick={() => setTax(values.tax_lines.filter((_, at) => at !== i))}
                    >
                      <IconTrash size={18} stroke={1.75} />
                    </IconButton>
                  )}
                </div>
                <NumberField label="Rate %" {...bind.text(`tax_lines.${i}.rate`, line.rate)} />
                <MoneyInput label="Tax" {...bind.money(`tax_lines.${i}.amount`, line.amount)} />
                <MoneyInput
                  label="On an amount of"
                  className="col-span-2"
                  {...bind.money(`tax_lines.${i}.taxable_amount`, line.taxable_amount)}
                />
              </li>
            ))}
          </ul>
          {!readOnly && (
            <Button
              variant="quiet"
              size="sm"
              className="mt-3"
              onClick={() =>
                setTax([
                  ...values.tax_lines,
                  {
                    label: taxName(values.supplier.country),
                    rate: null,
                    taxable_amount: null,
                    amount: null,
                  },
                ])
              }
            >
              <IconPlus size={16} stroke={2.2} aria-hidden="true" />
              Add a tax line
            </Button>
          )}
        </fieldset>
      </div>
    </div>
  );
}

interface DraftProps {
  label: string;
  value: string | null;
  mono?: boolean;
  readOnly?: boolean;
  className?: string;
  error?: string;
  lowConfidence?: string;
  edited?: boolean;
  "data-field": string;
  onDone: (value: string | null) => void;
  onTyping: (value: string | null | undefined) => void;
}

const dateProps = ({ onDone, onTyping: _, ...rest }: Omit<DraftProps, "label">) => ({
  ...rest,
  onChange: onDone,
});

/** A text field that hands over its value when it is left, so one change is one entry in the history. */
function DraftField({ value, onDone, onTyping, ...field }: DraftProps) {
  const [draft, setDraft] = useState<string | null>(null);
  function finish() {
    if (draft === null) return;
    setDraft(null);
    onTyping(undefined);
    const next = draft.trim() || null;
    if (next !== value) onDone(next);
  }
  return (
    <TextField
      {...field}
      autoComplete="off"
      maxLength={1000}
      placeholder="Not on the document"
      value={draft ?? value ?? ""}
      onChange={(event) => {
        setDraft(event.target.value);
        onTyping(event.target.value.trim() || null);
      }}
      onBlur={finish}
      onKeyDown={(event) => {
        if (event.key === "Enter") finish();
        if (event.key === "Escape" && draft !== null) {
          setDraft(null);
          onTyping(undefined);
        }
      }}
    />
  );
}

/** A rate: a number without a currency. */
function NumberField({ value, onDone, onTyping, ...field }: DraftProps) {
  const [refused, setRefused] = useState<string>();
  const read = (text: string | null) =>
    text === null ? null : parseAmount(text, { wholeDigits: 3, maxDecimals: 3 });
  return (
    <DraftField
      {...field}
      mono
      value={value}
      error={refused ?? field.error}
      onTyping={(text) => {
        const parsed = text ? read(text) : null;
        if (!text) onTyping(text);
        else if (parsed?.ok) onTyping(parsed.value);
      }}
      onDone={(text) => {
        const parsed = read(text);
        setRefused(parsed && !parsed.ok ? parsed.reason : undefined);
        if (!parsed) onDone(null);
        else if (parsed.ok) onDone(parsed.value);
      }}
    />
  );
}

/** The figure that matters most: as large as the total on the paper, and just as easy to change. */
function TotalInput(props: Omit<Parameters<typeof MoneyInput>[0], "label">) {
  return (
    <div className="col-span-2 mt-1 rounded-doc bg-canvas px-4 pt-2.5 pb-3">
      <MoneyInput
        {...props}
        label="Total"
        large
        className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 [&_label]:text-base [&_label]:font-bold [&_label]:text-ink [&>div]:mb-0 [&>div]:flex-wrap [&>p]:col-span-2 [&>p]:text-right"
      />
    </div>
  );
}

export const totalText = (values: Pick<Values, "total" | "currency">) =>
  values.total === null ? "Not printed" : formatMoney(values.total, values.currency);
