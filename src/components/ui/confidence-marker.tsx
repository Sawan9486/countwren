import { cn } from "@/lib/cn";

/** The model's own estimate, 0 to 1. One colour on purpose: it isn't a pass or a fail. */
export function ConfidenceMarker({ value }: { value: number }) {
  const filled = Math.max(1, Math.round(value * 4));
  return (
    <span className="inline-flex items-center gap-2 text-label font-semibold text-ink-muted">
      <span className="flex gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            className={cn(
              "h-3 w-1.5 rounded-full",
              segment <= filled ? "bg-ink-muted" : "bg-divider",
            )}
          />
        ))}
      </span>
      Confidence <span className="num">{value.toFixed(2)}</span>
    </span>
  );
}
