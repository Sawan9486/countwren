import { IconCheck } from "@tabler/icons-react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A real checkbox. With `hideLabel`, the label is for screen readers only (table rows). */
export function Checkbox({
  label,
  hideLabel,
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: ReactNode;
  hideLabel?: boolean;
}) {
  return (
    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2.5 font-medium has-disabled:cursor-not-allowed has-disabled:text-ink-muted pointer-coarse:min-h-11">
      <span className="relative grid size-5 shrink-0 place-items-center">
        <input
          type="checkbox"
          className="peer size-5 cursor-[inherit] appearance-none rounded-mark bg-surface inset-ring-[1.5px] inset-ring-border-input checked:bg-primary checked:inset-ring-primary disabled:bg-canvas"
          {...input}
        />
        <IconCheck
          size={14}
          stroke={3}
          className="pointer-events-none absolute text-on-primary opacity-0 peer-checked:opacity-100"
        />
      </span>
      <span className={cn(hideLabel && "sr-only")}>{label}</span>
    </label>
  );
}
