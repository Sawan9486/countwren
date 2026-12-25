"use client";

import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/cn";
import { Badge } from "./badge";

export interface FieldState {
  label: string;
  /** The problem, in one sentence. Outlines the input in orange. */
  error?: ReactNode;
  /** Set when the reading is uncertain. A sentence such as "Low confidence (0.62)." */
  lowConfidence?: ReactNode;
  edited?: boolean;
  hint?: ReactNode;
}

export function inputClass(state: Pick<FieldState, "error" | "lowConfidence">, mono?: boolean) {
  return cn(
    "min-h-11 w-full rounded-input px-3 py-2 text-base font-semibold text-ink outline-none",
    "[&[readonly]]:bg-canvas disabled:bg-canvas disabled:text-ink-muted",
    "inset-ring-[1.5px] focus-visible:outline-[2.5px] focus-visible:outline-offset-2 focus-visible:outline-primary",
    "placeholder:font-sans placeholder:font-medium placeholder:text-ink-muted",
    state.error
      ? "bg-surface inset-ring-2 inset-ring-error-line"
      : state.lowConfidence
        ? "bg-warning-wash inset-ring-border-input"
        : "bg-surface inset-ring-border-input [&[readonly]]:inset-ring-transparent",
    mono && "num",
  );
}

/** The label above an input and the sentences under it, linked for screen readers. */
export function FieldShell({
  label,
  error,
  lowConfidence,
  edited,
  hint,
  className,
  labelId,
  children,
}: FieldState & {
  className?: string;
  /** For controls that aren't inputs: names the label so the control can point at it. */
  labelId?: string;
  children: (ids: { id: string; describedBy: string | undefined }) => ReactNode;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? lowConfidence ?? hint;
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-1.5 flex min-h-4 items-center justify-between gap-2 text-label">
        <label id={labelId} htmlFor={id} className="font-semibold text-ink-muted">
          {label}
        </label>
        {edited && <span className="font-semibold text-primary">Edited</span>}
        {lowConfidence && !error && !edited && <Badge tone="warning">Check this</Badge>}
      </div>
      {children({ id, describedBy: note ? noteId : undefined })}
      {note && (
        <p
          id={noteId}
          className={cn(
            "mt-1.5 text-label",
            error
              ? "font-semibold text-error-text"
              : lowConfidence
                ? "font-semibold text-warning-text"
                : "text-ink-muted",
          )}
        >
          {note}
        </p>
      )}
    </div>
  );
}

export interface TextFieldProps
  extends FieldState, Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  mono?: boolean;
  large?: boolean;
}

export function TextField({
  label,
  error,
  lowConfidence,
  edited,
  hint,
  mono,
  large,
  className,
  ...input
}: TextFieldProps) {
  const state = { label, error, lowConfidence, edited, hint };
  return (
    <FieldShell {...state} className={className}>
      {({ id, describedBy }) => (
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(inputClass(state, mono), large && "text-right text-total!")}
          {...input}
        />
      )}
    </FieldShell>
  );
}

export interface TextAreaProps
  extends FieldState, Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> {}

export function TextArea({
  label,
  error,
  lowConfidence,
  edited,
  hint,
  className,
  rows = 3,
  ...input
}: TextAreaProps) {
  const state = { label, error, lowConfidence, edited, hint };
  return (
    <FieldShell {...state} className={className}>
      {({ id, describedBy }) => (
        <textarea
          id={id}
          rows={rows}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(inputClass(state), "block resize-y")}
          {...input}
        />
      )}
    </FieldShell>
  );
}
