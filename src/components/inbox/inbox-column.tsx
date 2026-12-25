"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** The heading and the list of cards. A strip above the document until 1280 px, then a column. */
export function InboxColumn({
  title = "Inbox",
  intro,
  tag,
  add,
  progress,
  hideOnPhone,
  children,
}: {
  title?: string;
  intro: ReactNode;
  tag: ReactNode;
  add?: ReactNode;
  progress?: ReactNode;
  hideOnPhone?: boolean;
  /** `InboxSlot`s. */
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "min-w-0 max-md:pb-16 xl:flex xl:min-h-0 xl:flex-col",
        hideOnPhone && "max-md:hidden",
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 pt-6 pb-4 md:px-5 md:pt-5 xl:block xl:pr-3">
        <div className="flex items-start justify-between gap-3 max-md:w-full">
          <div>
            <h1 className="text-xl tracking-[-0.5px]">{title}</h1>
            <p className="mt-0.5 text-ink-muted">{intro}</p>
          </div>
          {add}
        </div>
        <div className="xl:mt-3">
          {progress && <p className="mb-2 font-semibold text-primary">{progress}</p>}
          {tag}
        </div>
      </header>
      <ul className="relative grid grid-cols-1 gap-2.5 px-4 pb-6 md:flex md:gap-3 md:overflow-x-auto md:px-5 md:py-1 md:pb-5 xl:block xl:min-h-0 xl:flex-1 xl:space-y-2.5 xl:overflow-x-hidden xl:overflow-y-auto xl:pr-3 xl:pb-6">
        {children}
      </ul>
    </section>
  );
}

export const InboxSlot = ({ children, className }: { children: ReactNode; className?: string }) => (
  <li className={cn("md:w-68 md:shrink-0 xl:w-auto", className)}>{children}</li>
);

/** Rail, list and the open document side by side. See DESIGN section 7 for the widths. */
export function MainFrame({ rail, children }: { rail: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      {rail}
      <main className="min-w-0 flex-1 xl:grid xl:h-dvh xl:grid-cols-[var(--inbox-width)_minmax(0,1fr)_var(--fields-width)]">
        {children}
      </main>
    </div>
  );
}
