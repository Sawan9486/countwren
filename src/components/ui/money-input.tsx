"use client";

import { useState } from "react";
import { formatMoney } from "@/lib/format/money";
import { parseAmount } from "@/lib/validation/money";
import { TextField, type FieldState } from "./field";

export interface MoneyInputProps extends FieldState {
  /** Exact decimal string, or null when the document doesn't show it. */
  value: string | null;
  currency: string | null;
  /** What was typed, once the field is left or Enter is pressed. */
  onChange?: (value: string | null) => void;
  /** What is being typed, whenever it is a clear amount. Undefined when typing ends. */
  onPreview?: (value: string | null | undefined) => void;
  "data-field"?: string;
  /** For the total: bigger figures, at the right. */
  large?: boolean;
  readOnly?: boolean;
  className?: string;
}

/** Accepts "1,22,168.00", "£1,070" or "1070"; shows it in the document's own format. */
export function MoneyInput({
  value,
  currency,
  onChange,
  onPreview,
  readOnly,
  error,
  ...field
}: MoneyInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);

  function type(text: string) {
    setDraft(text);
    if (text.trim() === "") return onPreview?.(null);
    const parsed = parseAmount(text);
    if (parsed.ok) onPreview?.(parsed.value);
  }

  function finish() {
    if (draft === null) return;
    onPreview?.(undefined);
    if (draft.trim() === "") {
      setRefused(null);
      setDraft(null);
      onChange?.(null);
      return;
    }
    const parsed = parseAmount(draft);
    setRefused(parsed.ok ? null : parsed.reason);
    if (!parsed.ok) return; // keep what was typed so it can be corrected
    setDraft(null);
    if (parsed.value !== value) onChange?.(parsed.value);
  }

  return (
    <TextField
      {...field}
      mono
      inputMode="decimal"
      autoComplete="off"
      readOnly={readOnly}
      error={refused ?? error}
      value={draft ?? (value === null ? "" : formatMoney(value, currency))}
      placeholder="Not on the document"
      onChange={(event) => type(event.target.value)}
      onBlur={finish}
      onKeyDown={(event) => {
        if (event.key === "Enter") finish();
        if (event.key === "Escape" && draft !== null) {
          setDraft(null);
          setRefused(null);
          onPreview?.(undefined);
        }
      }}
    />
  );
}
