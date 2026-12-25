"use client";

import * as RadixTabs from "@radix-ui/react-tabs";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export const Tabs = RadixTabs.Root;
export const TabPanel = RadixTabs.Content;

export function TabList({
  label,
  items,
  className,
}: {
  label: string;
  items: { value: string; label: ReactNode; count?: number }[];
  className?: string;
}) {
  return (
    <RadixTabs.List
      aria-label={label}
      className={cn(
        "inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-primary-wash p-1",
        className,
      )}
    >
      {items.map((item) => (
        <RadixTabs.Trigger
          key={item.value}
          value={item.value}
          className="inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-full px-4 text-base font-bold whitespace-nowrap text-ink-muted transition-colors duration-150 hover:text-primary focus-visible:-outline-offset-2 data-[state=active]:bg-surface data-[state=active]:text-primary pointer-coarse:min-h-11"
        >
          {item.label}
          {item.count !== undefined && <span className="num text-xs">{item.count}</span>}
        </RadixTabs.Trigger>
      ))}
    </RadixTabs.List>
  );
}
