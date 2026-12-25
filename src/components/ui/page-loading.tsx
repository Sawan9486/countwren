import type { ReactNode } from "react";
import { Rail, type RailKey } from "./rail";

/** The frame of a page while its content is on the way, so nothing jumps when it arrives. */
export function PageLoading({
  current,
  title,
  intro,
  children,
}: {
  current: RailKey;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div data-loading className="flex min-h-dvh flex-col md:flex-row">
      <Rail current={current} />
      <main className="min-w-0 flex-1 px-4 pt-6 pb-24 md:px-8 md:pb-8">
        <h1 className="text-xl tracking-[-0.5px]">{title}</h1>
        <p className="mt-0.5 mb-6 text-ink-muted">{intro}</p>
        <p role="status" className="sr-only">
          Opening {title}…
        </p>
        {children}
      </main>
    </div>
  );
}
