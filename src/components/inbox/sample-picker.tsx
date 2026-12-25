"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Dialog } from "@/components/ui/dialog";
import { formatMoney } from "@/lib/format/money";

export interface SampleChoice {
  /** The document in this workspace that holds the sample. */
  documentId: string;
  sampleId: string;
  supplier: string;
  total: string | null;
  currency: string | null;
  photo: boolean;
}

/** The samples as small pictures. Each opens its document and shows its reading once more. */
export function SampleGrid({ samples, onPick }: { samples: SampleChoice[]; onPick?: () => void }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {samples.map((sample) => (
        <li key={sample.sampleId}>
          <Link
            href={`/app/documents/${sample.documentId}?replay=1`}
            onClick={onPick}
            className="flex h-full flex-col overflow-hidden rounded-doc bg-canvas hover:ring-[2.5px] hover:ring-primary/35"
          >
            <span className="block h-28 overflow-hidden px-3 pt-3">
              <Image
                src={`/samples/thumbs/${sample.sampleId}.png`}
                alt=""
                width={240}
                height={320}
                unoptimized
                className="mx-auto w-full max-w-36 rounded-t-mark shadow-doc"
              />
            </span>
            <span className="relative block grow bg-surface px-3 py-2.5 ring-1 ring-divider">
              <span className="block font-bold text-balance">{sample.supplier}</span>
              <span className="mt-0.5 flex flex-wrap justify-between gap-x-2 text-label text-ink-muted">
                <span>{sample.photo ? "Photo" : "PDF"}</span>
                {sample.total !== null && (
                  <span className="num">{formatMoney(sample.total, sample.currency)}</span>
                )}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export const SAMPLES_NOTE =
  "These 19 documents are already in the demo. Pick one to watch its saved reading again. The suppliers are made up.";

export function SamplePicker({
  samples,
  trigger,
}: {
  samples: SampleChoice[];
  trigger: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={trigger}
      title="Try a sample"
      description={SAMPLES_NOTE}
    >
      <SampleGrid samples={samples} onPick={() => setOpen(false)} />
    </Dialog>
  );
}
