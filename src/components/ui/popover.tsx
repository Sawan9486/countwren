"use client";

import * as RadixPopover from "@radix-ui/react-popover";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** `trigger` must be a single button. */
export function Popover({
  trigger,
  label,
  compact,
  align = compact ? "end" : "start",
  open,
  onOpenChange,
  children,
}: {
  trigger: ReactNode;
  label: string;
  /** A short list of actions: narrow, and it closes when one is chosen. */
  compact?: boolean;
  align?: "start" | "end";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <RadixPopover.Root open={open} onOpenChange={onOpenChange}>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          aria-label={label}
          align={align}
          sideOffset={8}
          collisionPadding={16}
          className={cn(
            "z-50 max-w-[calc(100vw-2rem)] rounded-card bg-surface shadow-doc outline-none",
            compact ? "w-56 p-1.5" : "w-80 p-5",
          )}
        >
          {compact ? (
            <RadixPopover.Close asChild>
              {/* A click on any action inside also closes the list. */}
              <div role="presentation" className="contents">
                {children}
              </div>
            </RadixPopover.Close>
          ) : (
            children
          )}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}

/** One action in a compact list. */
export const MenuItem = ({
  children,
  ...button
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    className="flex min-h-11 w-full items-center rounded-input px-3 text-left font-semibold enabled:hover:bg-primary-wash enabled:hover:text-primary disabled:text-ink-muted disabled:opacity-45"
    {...button}
  >
    {children}
  </button>
);
