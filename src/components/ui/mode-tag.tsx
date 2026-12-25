"use client";

import { cn } from "@/lib/cn";
import { Button } from "./button";
import { Popover } from "./popover";

export type ModeShown = "fixture" | "byok" | "live";

const TEXT = {
  fixture: {
    label: "Demo mode: sample results",
    explain:
      "This demo reads the 19 sample documents from pre-written results, so it costs nothing to run. The checks, flags, review and export are the real code. Add your own Anthropic key to read your own files.",
  },
  byok: {
    label: "Using your key",
    explain:
      "Your documents are read by Claude using your own key, straight from this browser tab.",
  },
};

/** Says plainly how documents are being read. Live mode needs no label. */
export function ModeTag({ mode, onUseKey }: { mode: ModeShown; onUseKey?: () => void }) {
  if (mode === "live") return null;
  const { label, explain } = TEXT[mode];
  return (
    <Popover
      label={label}
      trigger={
        <button
          type="button"
          className="inline-flex min-h-8 items-center gap-2 rounded-full bg-surface px-3 text-label font-semibold whitespace-nowrap text-ink-muted hover:text-primary data-[state=open]:text-primary pointer-coarse:min-h-11"
        >
          <span
            className={cn("size-2 rounded-full", mode === "byok" ? "bg-primary" : "bg-ink-muted")}
          />
          {label}
        </button>
      }
    >
      <p className="text-base">{explain}</p>
      {onUseKey && (
        <Button variant="quiet" size="sm" className="mt-4" onClick={onUseKey}>
          {mode === "byok" ? "Change or forget the key" : "Use your own key"}
        </Button>
      )}
    </Popover>
  );
}
