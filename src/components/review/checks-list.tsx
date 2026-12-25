import { cn } from "@/lib/cn";

export interface Check {
  label: string;
  /** "pass", "fail" (error), "look" (warning) or "skipped" when there was nothing to compare. */
  result: "pass" | "fail" | "look" | "skipped";
  /** What to say instead of "Yes": the difference, for example "$63.00 off". */
  detail?: string;
  onOpen?: () => void;
}

const WORDS = { pass: "Yes", fail: "No", look: "Check this", skipped: "Not checked" };

export function ChecksList({ checks }: { checks: Check[] }) {
  return (
    <ul className="divide-y divide-divider">
      {checks.map(({ label, result, detail, onOpen }) => {
        const row = (
          <>
            <span className="font-medium">{label}</span>
            <span
              className={cn(
                "shrink-0 text-right font-bold",
                result === "pass" && "text-success-text",
                result === "fail" && "text-error-text",
                result === "look" && "text-warning-text",
                result === "skipped" && "font-medium text-ink-muted",
              )}
            >
              {detail ?? WORDS[result]}
            </span>
          </>
        );
        const layout = "flex w-full items-baseline justify-between gap-4 py-2.5 text-left";
        return (
          <li key={label}>
            {onOpen ? (
              <button type="button" onClick={onOpen} className={cn(layout, "hover:text-primary")}>
                {row}
              </button>
            ) : (
              <div className={layout}>{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
