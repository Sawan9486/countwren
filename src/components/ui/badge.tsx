import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const tones = {
  blue: "bg-primary-wash text-primary",
  muted: "bg-primary-wash text-ink-muted",
  success: "bg-success-wash text-success-text",
  warning: "bg-warning-wash text-warning-text",
  error: "bg-error-wash text-error-text",
};

export type Tone = keyof typeof tones;

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}
