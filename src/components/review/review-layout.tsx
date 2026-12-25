"use client";

import { IconChevronLeft } from "@tabler/icons-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useList } from "@/components/inbox/inbox";
import { TabList, TabPanel, Tabs } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";

export type ReviewTab = "document" | "fields";

/** The open document and its fields: side by side, or as two tabs where there isn't room. */
export function ReviewLayout({
  filename,
  tab,
  onTab,
  viewer,
  total,
  fields,
  actions,
  hideOnPhone,
}: {
  filename: string;
  tab: ReviewTab;
  onTab: (tab: ReviewTab) => void;
  viewer: ReactNode;
  /** The total, pinned under the tabs where the document and fields share the space. */
  total?: ReactNode;
  fields: ReactNode;
  actions?: ReactNode;
  /** The list is showing instead. */
  hideOnPhone?: boolean;
}) {
  const { listAt, name } = useList();
  return (
    <Tabs
      value={tab}
      onValueChange={(value) => onTab(value as ReviewTab)}
      className={cn(
        "min-w-0 lg:grid lg:grid-cols-[minmax(0,1fr)_22.5rem] xl:contents",
        hideOnPhone && "max-md:hidden",
      )}
    >
      <div className="sticky top-0 z-20 space-y-3 bg-canvas px-4 pt-3 pb-3 md:px-5 lg:hidden">
        <div className="flex items-center gap-2 md:hidden">
          <Link
            href={listAt}
            aria-label={`Back to the ${name}`}
            className="inline-grid size-9 shrink-0 place-items-center rounded-full bg-surface text-ink hover:bg-primary hover:text-on-primary pointer-coarse:size-11"
          >
            <IconChevronLeft size={20} stroke={2} aria-hidden="true" />
          </Link>
          <h1 className="truncate text-base font-semibold">{filename}</h1>
        </div>
        <TabList
          label="Document and fields"
          className="flex w-full"
          items={[
            { value: "document", label: "Document" },
            { value: "fields", label: "Fields" },
          ]}
        />
        {total && <div className="[&>p]:bg-surface">{total}</div>}
      </div>

      <TabPanel
        value="document"
        forceMount
        tabIndex={-1}
        className="min-w-0 max-lg:data-[state=inactive]:hidden xl:flex xl:min-h-0 xl:flex-col"
      >
        {viewer}
      </TabPanel>

      <TabPanel
        value="fields"
        forceMount
        tabIndex={-1}
        className="flex min-w-0 flex-col bg-surface max-lg:data-[state=inactive]:hidden lg:rounded-l-panel xl:h-dvh xl:min-h-0"
      >
        <div className="flex-1 px-4 py-5 md:px-6 xl:min-h-0 xl:overflow-y-auto">{fields}</div>
        {actions && (
          <div className="sticky bottom-0 z-10 border-t border-divider bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6 lg:rounded-bl-panel xl:pb-5">
            {actions}
          </div>
        )}
      </TabPanel>
    </Tabs>
  );
}
