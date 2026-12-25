"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useReading } from "@/components/reading/provider";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { RadioCards } from "@/components/ui/radio-cards";
import { FORMATS, type ExportFormat } from "@/lib/export/formats";
import type { DocumentFilter } from "@/lib/history/filter";

export type Wanted = { documentIds: string[] } | { filter: DocumentFilter };

const documentsOf = (count: number) => `${count} ${count === 1 ? "document" : "documents"}`;

const CHOICES = (Object.keys(FORMATS) as ExportFormat[]).map((value) => ({
  value,
  title: FORMATS[value].name,
  note: FORMATS[value].note,
}));

/** Starts a download without leaving the page. */
export function download(url: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = "";
  link.click();
}

/** Asks for the format, makes the export and downloads it. */
export function ExportDialog({
  wanted,
  count,
  approved,
  onClose,
  onExported,
}: {
  /** Which documents. Closed while this is null. */
  wanted: Wanted | null;
  count: number;
  /** How many of them are approved. The others stay behind. */
  approved: number;
  onClose: () => void;
  onExported?: () => void;
}) {
  const router = useRouter();
  const { toast } = useReading();
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [markExported, setMarkExported] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const left = count - approved;

  function close() {
    setProblem(null);
    onClose();
  }

  async function run() {
    setBusy(true);
    setProblem(null);
    try {
      const response = await fetch("/api/exports", {
        method: "POST",
        body: JSON.stringify({ ...wanted, format, markExported }),
      });
      const body = (await response.json()) as {
        count?: number;
        downloadUrl?: string;
        error?: { message: string };
      };
      if (!response.ok || !body.downloadUrl)
        return setProblem(body.error?.message ?? "That didn't work. Try again in a moment.");
      download(body.downloadUrl);
      toast(
        "success",
        `Exported ${documentsOf(body.count!)} to ${FORMATS[format].short}.${markExported ? " Marked as exported." : ""}`,
      );
      close();
      onExported?.();
      router.refresh();
    } catch {
      setProblem("The connection was lost. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={wanted !== null}
      onOpenChange={(open) => !open && close()}
      title={approved === 0 ? "Nothing to export yet" : `Export ${documentsOf(approved)}`}
      description={
        approved === 0
          ? "Only approved documents can be exported. Approve them in the inbox first."
          : left > 0
            ? `${documentsOf(left)} ${left === 1 ? "isn't" : "aren't"} approved, so ${left === 1 ? "it stays" : "they stay"} behind.`
            : undefined
      }
      actions={
        approved === 0 ? (
          <DialogClose asChild>
            <Button variant="quiet">Close</Button>
          </DialogClose>
        ) : (
          <>
            <DialogClose asChild>
              <Button variant="plain">Cancel</Button>
            </DialogClose>
            <Button loading={busy} onClick={() => void run()}>
              Export and download
            </Button>
          </>
        )
      }
    >
      {approved > 0 && (
        <>
          <RadioCards label="Format" options={CHOICES} value={format} onChange={setFormat} />
          <div className="mt-3">
            <Checkbox
              label="Mark as exported"
              checked={markExported}
              onChange={(event) => setMarkExported(event.target.checked)}
            />
          </div>
          {problem && (
            <p role="alert" className="mt-3 font-semibold text-error-text">
              {problem}
            </p>
          )}
        </>
      )}
    </Dialog>
  );
}
