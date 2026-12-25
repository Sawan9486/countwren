import type { ReactNode } from "react";

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="num inline-grid h-6 min-w-6 place-items-center rounded-mark bg-primary-wash px-1.5 text-xs font-bold text-ink">
      {children}
    </kbd>
  );
}
