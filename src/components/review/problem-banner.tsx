import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** The first thing in the panel: what is wrong, in one plain sentence, and one button that fixes it. */
export function ProblemBanner({
  severity = "error",
  title,
  children,
  fixLabel,
  onFix,
  others = 0,
}: {
  severity?: "error" | "warning";
  title: string;
  children: ReactNode;
  fixLabel?: ReactNode;
  onFix?: () => void;
  /** How many more problems there are. */
  others?: number;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "rounded-card px-4 py-3.5",
        severity === "error" ? "bg-error text-on-error" : "bg-warning-wash text-ink",
      )}
    >
      <h3 id={titleId} className="text-md">
        {title}
      </h3>
      <p className="mt-0.5 font-medium">{children}</p>
      {(fixLabel || others > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {fixLabel && (
            <Button variant="dark" size="sm" onClick={onFix}>
              {fixLabel}
            </Button>
          )}
          {others > 0 && (
            <span className="text-label font-semibold">
              and {others} more {others === 1 ? "problem" : "problems"} below
            </span>
          )}
        </div>
      )}
    </section>
  );
}

/** An amount inside a sentence. */
export function Figure({ children }: { children: ReactNode }) {
  return <span className="num font-bold whitespace-nowrap">{children}</span>;
}
