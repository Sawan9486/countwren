"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { TextArea } from "@/components/ui/field";

/** With errors left, approving needs a note that stays on the document. */
export function ApproveButton({
  errors,
  noun = "invoice",
  busy,
  open,
  onOpenChange,
  onApprove,
}: {
  errors: number;
  noun?: string;
  busy?: boolean;
  /** The dialog for the note, so that a shortcut can open it too. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onApprove?: (note?: string) => void;
}) {
  const [note, setNote] = useState("");
  if (errors === 0)
    return (
      <Button size="lg" className="flex-2" loading={busy} onClick={() => onApprove?.()}>
        Approve {noun}
      </Button>
    );
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      trigger={
        <Button size="lg" className="flex-2" loading={busy}>
          Approve anyway
        </Button>
      }
      title={`Approve with ${errors} ${errors === 1 ? "error" : "errors"}`}
      description="Add a note for the record. It stays on the document and goes into the export."
      actions={
        <>
          <DialogClose asChild>
            <Button variant="quiet">Go back</Button>
          </DialogClose>
          <Button
            disabled={note.trim().length < 5}
            onClick={() => {
              onApprove?.(note.trim());
              onOpenChange?.(false);
            }}
          >
            Approve with this note
          </Button>
        </>
      }
    >
      <TextArea
        label="Note"
        value={note}
        maxLength={300}
        placeholder="Supplier confirmed the typo by email"
        onChange={(event) => setNote(event.target.value)}
      />
    </Dialog>
  );
}
