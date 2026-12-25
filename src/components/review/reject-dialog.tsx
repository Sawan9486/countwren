"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { TextArea } from "@/components/ui/field";
import { cn } from "@/lib/cn";

export type RejectReason = "duplicate" | "not_an_invoice" | "not_needed" | "other";
export const REASONS: Record<RejectReason, string> = {
  duplicate: "It's a copy of another one",
  not_an_invoice: "It isn't an invoice or receipt",
  not_needed: "It isn't needed",
  other: "Something else",
};

export function RejectDialog({
  reason,
  onReason,
  onClose,
  onReject,
}: {
  /** The chosen reason. Undefined: nothing chosen yet. Null: the dialog is closed. */
  reason: RejectReason | undefined | null;
  onReason: (reason: RejectReason) => void;
  onClose: () => void;
  onReject: (reason: RejectReason, note: string) => void;
}) {
  const [note, setNote] = useState("");
  return (
    <Dialog
      open={reason !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Reject this document"
      description="It leaves the inbox and won't be exported. You can bring it back later."
      actions={
        <>
          <DialogClose asChild>
            <Button variant="quiet">Go back</Button>
          </DialogClose>
          <Button
            variant="danger"
            disabled={!reason}
            onClick={() => reason && onReject(reason, note.trim())}
          >
            Reject it
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="mb-1.5 text-label font-semibold text-ink-muted">Why?</legend>
        {(Object.entries(REASONS) as [RejectReason, string][]).map(([value, label]) => (
          <label
            key={value}
            className={cn(
              "flex min-h-11 cursor-pointer items-center gap-3 rounded-input px-3 font-medium",
              value === reason && "bg-primary-wash text-primary",
            )}
          >
            <input
              type="radio"
              name="reason"
              value={value}
              checked={value === reason}
              onChange={() => onReason(value)}
              className="size-4 accent-primary"
            />
            {label}
          </label>
        ))}
      </fieldset>
      <TextArea
        label="Note (optional)"
        className="mt-4"
        value={note}
        maxLength={300}
        onChange={(event) => setNote(event.target.value)}
      />
    </Dialog>
  );
}
