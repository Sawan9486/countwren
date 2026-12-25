"use client";

import { SampleGrid, SAMPLES_NOTE } from "./sample-picker";
import { useList } from "./inbox";

/** Everything is done: the space for the document shows what else there is to try. */
export function NothingWaiting() {
  const { samples } = useList();
  return (
    <section className="min-w-0 px-4 pt-2 pb-10 md:px-5 xl:col-span-2 xl:overflow-y-auto xl:px-6 xl:pt-6">
      <h2 className="text-lg tracking-[-0.3px]">Nothing waiting</h2>
      <p className="mt-1 mb-5 max-w-xl text-ink-muted">
        Everything has been checked. Add documents to the inbox, or try a sample. {SAMPLES_NOTE}
      </p>
      <div className="max-w-3xl">
        <SampleGrid samples={samples} />
      </div>
    </section>
  );
}
