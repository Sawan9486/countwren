"use client";

import { IconArrowDown, IconArrowUp, IconDots, IconPlus, IconTrash } from "@tabler/icons-react";
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/cn";
import { formatAmount, formatMoney, formatQuantity } from "@/lib/format/money";
import type { ShownFlag } from "@/lib/review/problems";
import type { Values } from "@/lib/review/values";
import { parseAmount } from "@/lib/validation/money";

export type Line = Values["line_items"][number];
type Key = keyof Line;

interface Column {
  key: Key;
  label: string;
  /** What the column is called in the narrow layout, where it has no heading. */
  short?: string;
  number?: { wholeDigits: number; maxDecimals: number };
}

const TEXT: Column = { key: "description", label: "Item" };
const CODE: Column = { key: "code", label: "Code" };
const QUANTITY: Column = {
  key: "quantity",
  label: "Quantity",
  short: "Qty",
  number: { wholeDigits: 10, maxDecimals: 4 },
};
const PRICE: Column = {
  key: "unit_price",
  label: "Price",
  number: { wholeDigits: 10, maxDecimals: 4 },
};
const RATE: Column = {
  key: "tax_rate",
  label: "Tax %",
  number: { wholeDigits: 3, maxDecimals: 3 },
};
const AMOUNT: Column = {
  key: "amount",
  label: "Amount",
  number: { wholeDigits: 12, maxDecimals: 2 },
};
const NARROW = [TEXT, QUANTITY, PRICE, AMOUNT];
const WIDE = [TEXT, CODE, QUANTITY, PRICE, RATE, AMOUNT];

export const EMPTY_LINE: Line = {
  description: "",
  code: null,
  quantity: null,
  unit_price: null,
  tax_rate: null,
  amount: null,
};

function show(line: Line, column: Column, currency: string | null): string {
  const value = line[column.key];
  if (value === null) return "";
  if (column.key === "amount") return formatAmount(value, currency);
  if (column.key === "unit_price")
    // Prices per piece can have more than two decimals, and none may be hidden.
    return /\.\d{3,}$/.test(value)
      ? formatQuantity(value, currency)
      : formatAmount(value, currency);
  return column.number ? formatQuantity(value, currency) : value;
}

/** Works like a spreadsheet: Tab, Enter and the arrow keys move between cells. */
export function LinesEditor({
  lines,
  currency,
  flags,
  wide,
  limit,
  onChange,
  onPreview,
}: {
  lines: Line[];
  currency: string | null;
  flags: readonly ShownFlag[];
  /** One row per line, with codes and tax rates. Otherwise two rows, for narrow places. */
  wide?: boolean;
  /** Show only the first few lines. */
  limit?: number;
  onChange: (lines: Line[]) => void;
  onPreview: (lines: Line[] | undefined) => void;
}) {
  // Codes and tax rates take a second row, and only where a line has one. All of it has to fit
  // beside the inbox without scrolling sideways.
  const hasMore = wide && lines.some((line) => line.code !== null || line.tax_rate !== null);
  const columns = hasMore ? WIDE : NARROW;
  const grid = useRef<HTMLDivElement>(null);
  /** The one cell that Tab stops at when coming from outside. */
  const [current, setCurrent] = useState({ row: 0, column: 0 });
  const wanted = useRef<{ row: number; column: number; menu?: boolean } | null>(null);
  const shown = limit ? lines.slice(0, limit) : lines;
  const lastColumn = columns.length; // the menu of each line comes after its values
  const at = {
    row: Math.min(current.row, Math.max(0, shown.length - 1)),
    column: Math.min(current.column, lastColumn),
  };

  function cell(row: number, column: number) {
    return grid.current?.querySelector<HTMLElement>(`[data-cell="${row}.${column}"]`);
  }
  function go(row: number, column: number) {
    const target = cell(row, column);
    if (!target) return false;
    target.focus();
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)
      target.select();
    return true;
  }
  useEffect(() => {
    const next = wanted.current;
    if (!next || !cell(next.row, next.column)) return;
    wanted.current = null;
    // A menu gives the focus back to its button when it closes. This goes after that.
    if (next.menu) setTimeout(() => go(next.row, next.column), 50);
    else go(next.row, next.column);
  });

  const replace = (row: number, key: Key, value: string | null) =>
    lines.map((line, i) =>
      i === row ? { ...line, [key]: key === "description" ? (value ?? "") : value } : line,
    );
  function add() {
    wanted.current = { row: lines.length, column: 0 };
    onChange([...lines, EMPTY_LINE]);
  }
  function remove(row: number) {
    if (lines.length > 1)
      wanted.current = { row: Math.min(row, lines.length - 2), column: 0, menu: true };
    onChange(lines.filter((_, i) => i !== row));
  }
  function moveLine(row: number, by: 1 | -1) {
    const next = [...lines];
    [next[row], next[row + by]] = [next[row + by]!, next[row]!];
    wanted.current = { row: row + by, column: lastColumn, menu: true };
    onChange(next);
  }

  function key(event: KeyboardEvent) {
    const place = (event.target as HTMLElement).dataset.cell;
    if (!place || event.altKey || event.ctrlKey || event.metaKey) return;
    const [row, column] = place.split(".").map(Number) as [number, number];
    const box = event.target as HTMLInputElement;
    const isText = "selectionStart" in box;
    const whole = isText && box.selectionStart === 0 && box.selectionEnd === box.value.length;
    const atStart = !isText || whole || box.selectionEnd === 0;
    const atEnd = !isText || whole || box.selectionStart === box.value.length;
    const last = shown.length - 1;
    let moved = false;
    switch (event.key) {
      case "ArrowUp":
        moved = go(row - 1, column);
        break;
      case "ArrowDown":
        moved = go(row + 1, column);
        break;
      case "ArrowLeft":
        moved = atStart && column > 0 && go(row, column - 1);
        break;
      case "ArrowRight":
        moved = atEnd && column < lastColumn && go(row, column + 1);
        break;
      case "Tab":
        // Moves through the cells, and out of the grid at either end.
        moved = event.shiftKey
          ? column > 0
            ? go(row, column - 1)
            : go(row - 1, lastColumn)
          : column < lastColumn
            ? go(row, column + 1)
            : go(row + 1, 0);
        break;
      case "Enter":
        if (!isText) return; // it presses the button
        moved = true;
        if (event.shiftKey) go(row - 1, column);
        else if (row < last) go(row + 1, column);
        else if (limit && lines.length > limit) box.blur();
        else {
          box.blur(); // finishes this cell before there is a new line
          setTimeout(() => addAfter.current());
        }
        break;
      default:
        return;
    }
    if (moved) event.preventDefault();
  }
  // Enter in the last line first changes the lines, so adding has to see the result of that.
  const addAfter = useRef(add);
  useEffect(() => {
    addAfter.current = add;
  });

  function focus(event: FocusEvent) {
    const place = (event.target as HTMLElement).dataset.cell;
    if (!place) return;
    const [row, column] = place.split(".").map(Number) as [number, number];
    setCurrent({ row, column });
  }

  const template = wide
    ? hasMore
      ? "grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1.6fr)_2.75rem]"
      : "grid-cols-[1.5rem_minmax(0,1fr)_4rem_5.5rem_6.75rem_2.75rem]"
    : "grid-cols-[3.75rem_0.75rem_minmax(0,1fr)_minmax(0,1.25fr)]";

  return (
    <div>
      {shown.length === 0 ? (
        <p className="text-ink-muted">There are no lines yet.</p>
      ) : (
        <div
          ref={grid}
          role="grid"
          aria-label="Line items"
          aria-rowcount={lines.length + 1}
          onKeyDown={key}
          onFocus={focus}
        >
          <div
            role="row"
            className={cn(
              wide
                ? `grid ${template} gap-x-2 pb-1.5 text-label font-semibold text-ink-muted`
                : "sr-only",
            )}
          >
            {wide && (
              <span role="columnheader">
                <span className="sr-only">Number</span>
              </span>
            )}
            {columns.map((column) => (
              <span
                key={column.key}
                role="columnheader"
                className={cn(
                  column.number && "pr-2.5 text-right",
                  hasMore && column === TEXT && "sr-only",
                )}
              >
                {column.label}
              </span>
            ))}
            <span role="columnheader">
              <span className="sr-only">Actions</span>
            </span>
          </div>
          {shown.map((line, row) => {
            const wrong = flags.find(
              (flag) =>
                flag.code === "LINE_AMOUNT" && flag.fields.includes(`line_items.${row}.amount`),
            );
            const cellOf = (column: Column, i: number) => (
              <Cell
                key={column.key}
                column={column}
                value={show(line, column, currency)}
                name={`${column.label}, line ${row + 1}`}
                place={`${row}.${i}`}
                field={`line_items.${row}.${column.key}`}
                stop={at.row === row && at.column === i}
                wrong={column.key === "amount" && !!wrong}
                note={wrong ? `line-${row}-note` : undefined}
                className={cn(
                  column === TEXT && !wide && "col-span-4 pr-11",
                  column === TEXT && hasMore && "col-span-5 col-start-2",
                  column === CODE && "col-start-2",
                )}
                onDone={(value) => onChange(replace(row, column.key, value))}
                onPreview={(value) =>
                  onPreview(value === undefined ? undefined : replace(row, column.key, value))
                }
              />
            );
            const menu = (
              <span
                role="gridcell"
                className={cn(
                  !wide && "absolute top-2.5 right-0",
                  hasMore && "col-start-7 row-start-1",
                )}
              >
                <LineMenu
                  number={row + 1}
                  place={`${row}.${lastColumn}`}
                  stop={at.row === row && at.column === lastColumn}
                  onUp={row > 0 ? () => moveLine(row, -1) : undefined}
                  onDown={row < lines.length - 1 ? () => moveLine(row, 1) : undefined}
                  onRemove={() => remove(row)}
                />
              </span>
            );
            return (
              <div
                key={row}
                role="row"
                aria-rowindex={row + 2}
                className={cn(
                  "relative grid items-center gap-x-2 border-t border-divider",
                  template,
                  wide ? "gap-y-1 py-1.5" : "gap-y-1 py-2.5",
                )}
              >
                {wide && (
                  <span role="rowheader" className="num text-xs text-ink-muted">
                    {row + 1}
                  </span>
                )}
                {wide ? (
                  <>
                    {columns.map(cellOf)}
                    {menu}
                  </>
                ) : (
                  <>
                    {cellOf(TEXT, 0)}
                    {cellOf(QUANTITY, 1)}
                    <span aria-hidden="true" className="text-center text-ink-muted">
                      ×
                    </span>
                    {cellOf(PRICE, 2)}
                    {cellOf(AMOUNT, 3)}
                    {menu}
                  </>
                )}
                {wrong && (
                  <span
                    role="gridcell"
                    className="col-span-full flex flex-wrap items-center justify-end gap-x-3 gap-y-1 pt-0.5 text-label font-semibold text-error-text"
                  >
                    <span id={`line-${row}-note`}>
                      Quantity times price is{" "}
                      <span className="num">{formatMoney(wrong.expected!, currency)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onChange(replace(row, "amount", wrong.expected))}
                      className="min-h-8 rounded-full bg-error-wash px-3 font-bold hover:bg-error-text hover:text-surface pointer-coarse:min-h-11"
                    >
                      Use {formatMoney(wrong.expected!, currency)}
                    </button>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
      {(!limit || lines.length <= limit) && (
        <Button variant="quiet" size="sm" className="mt-3" onClick={add}>
          <IconPlus size={16} stroke={2.2} aria-hidden="true" />
          Add a line
        </Button>
      )}
    </div>
  );
}

function Cell({
  column,
  value,
  name,
  place,
  field,
  stop,
  wrong,
  note,
  className,
  onDone,
  onPreview,
}: {
  column: Column;
  value: string;
  name: string;
  place: string;
  field: string;
  stop: boolean;
  wrong: boolean;
  note?: string;
  className?: string;
  onDone: (value: string | null) => void;
  onPreview: (value: string | null | undefined) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);

  function read(text: string): { ok: true; value: string | null } | { ok: false; reason: string } {
    if (text.trim() === "") return { ok: true, value: null };
    return column.number ? parseAmount(text, column.number) : { ok: true, value: text.trim() };
  }
  function type(text: string) {
    setDraft(text);
    const next = read(text);
    if (next.ok) onPreview(next.value);
  }
  function finish() {
    if (draft === null) return;
    const next = read(draft);
    onPreview(undefined);
    setRefused(next.ok ? null : next.reason);
    if (!next.ok) return; // keep what was typed so it can be corrected
    setDraft(null);
    if (draft !== value) onDone(next.value);
  }

  const props = {
    "data-cell": place,
    "data-field": field,
    tabIndex: stop ? 0 : -1,
    "aria-label": name,
    "aria-invalid": wrong || refused ? true : undefined,
    "aria-describedby": refused ? `${place}-refused` : wrong ? note : undefined,
    value: draft ?? value,
    onBlur: finish,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== "Escape" || draft === null) return;
      setDraft(null);
      setRefused(null);
      onPreview(undefined);
    },
    className: cn(
      "block min-h-9 w-full rounded-input bg-surface px-2.5 py-2 text-base font-medium text-ink outline-none pointer-coarse:min-h-11",
      "inset-ring-[1.5px] inset-ring-border-input focus-visible:outline-[2.5px] focus-visible:outline-offset-1 focus-visible:outline-primary",
      column.number && "num text-right",
      (wrong || refused) && "inset-ring-2 inset-ring-error-line",
    ),
  };
  return (
    <span role="gridcell" className={cn("min-w-0", className)}>
      {column.number || column.key === "code" ? (
        <input
          {...props}
          inputMode={column.number ? "decimal" : undefined}
          autoComplete="off"
          onChange={(event) => type(event.target.value)}
        />
      ) : (
        <textarea
          {...props}
          rows={1}
          onChange={(event) => type(event.target.value)}
          className={cn(props.className, "field-sizing-content resize-none")}
        />
      )}
      {refused && (
        <span
          id={`${place}-refused`}
          role="alert"
          className="mt-1 block text-label font-semibold text-error-text"
        >
          {refused}
        </span>
      )}
    </span>
  );
}

function LineMenu({
  number,
  place,
  stop,
  onUp,
  onDown,
  onRemove,
}: {
  number: number;
  place: string;
  stop: boolean;
  onUp?: () => void;
  onDown?: () => void;
  onRemove: () => void;
}) {
  const item =
    "flex min-h-11 w-full items-center gap-2.5 rounded-input px-3 text-left font-semibold enabled:hover:bg-primary-wash enabled:hover:text-primary disabled:text-ink-muted disabled:opacity-45";
  return (
    <Popover
      label={`Line ${number}`}
      compact
      trigger={
        <IconButton
          label={`Line ${number}: move or remove`}
          data-cell={place}
          tabIndex={stop ? 0 : -1}
          className="text-primary"
        >
          <IconDots size={18} stroke={2} />
        </IconButton>
      }
    >
      <button type="button" className={item} disabled={!onUp} onClick={onUp}>
        <IconArrowUp size={18} stroke={1.75} aria-hidden="true" /> Move up
      </button>
      <button type="button" className={item} disabled={!onDown} onClick={onDown}>
        <IconArrowDown size={18} stroke={1.75} aria-hidden="true" /> Move down
      </button>
      <button type="button" className={item} onClick={onRemove}>
        <IconTrash size={18} stroke={1.75} aria-hidden="true" /> Remove line {number}
      </button>
    </Popover>
  );
}
