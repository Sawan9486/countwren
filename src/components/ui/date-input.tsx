"use client";

import { useState } from "react";
import { formatDate, formatShortDate } from "@/lib/format/dates";
import { parseDate } from "@/lib/validation/dates";
import { TextField, type FieldState } from "./field";

export interface DateInputProps extends FieldState {
  /** ISO date, or null when the document doesn't show it. */
  value: string | null;
  /** The supplier's country decides whether 04/11 is April or November. */
  country: string | null;
  onChange?: (value: string | null) => void;
  readOnly?: boolean;
  className?: string;
  "data-field"?: string;
  placeholder?: string;
  /** Text to start with, as if it had been typed. */
  initialDraft?: string;
}

export function DateInput({
  value,
  country,
  onChange,
  readOnly,
  error,
  className,
  initialDraft,
  placeholder = "Not on the document",
  ...field
}: DateInputProps) {
  const start = initialDraft === undefined ? null : parseDate(initialDraft, country);
  const [draft, setDraft] = useState<string | null>(initialDraft ?? null);
  const [options, setOptions] = useState<[string, string] | null>(
    start?.kind === "ambiguous" ? start.options : null,
  );
  const [refused, setRefused] = useState<string | null>(null);

  function accept(iso: string | null) {
    setDraft(null);
    setOptions(null);
    setRefused(null);
    if (iso !== value) onChange?.(iso);
  }

  function finish() {
    if (draft === null) return;
    if (draft.trim() === "") return accept(null);
    const parsed = parseDate(draft, country);
    if (parsed.kind === "ok") return accept(parsed.iso);
    setOptions(parsed.kind === "ambiguous" ? parsed.options : null);
    setRefused(
      parsed.kind === "invalid" ? `"${draft}" isn't a date. Type it like 4 Nov 2026.` : null,
    );
  }

  return (
    <div className={className}>
      <TextField
        {...field}
        mono
        autoComplete="off"
        readOnly={readOnly}
        error={refused ?? error}
        value={draft ?? (value === null ? "" : formatDate(value))}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => event.key === "Enter" && finish()}
      />
      {options && (
        <div role="group" aria-label="Which date is it?" className="mt-2 flex flex-wrap gap-2">
          {options.map((iso) => (
            <button
              key={iso}
              type="button"
              onClick={() => accept(iso)}
              className="num min-h-9 rounded-full bg-primary-wash px-3 text-label font-bold text-primary hover:bg-primary hover:text-on-primary pointer-coarse:min-h-11"
            >
              {formatShortDate(iso)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
