import { IconX } from "@tabler/icons-react";
import { Button } from "./button";

export function FilterBar({
  filters,
  onRemove,
  onClear,
}: {
  filters: { key: string; label: string }[];
  onRemove?: (key: string) => void;
  onClear?: () => void;
}) {
  if (filters.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul className="contents" aria-label="Active filters">
        {filters.map((filter) => (
          <li key={filter.key}>
            <button
              type="button"
              onClick={() => onRemove?.(filter.key)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface pr-2.5 pl-3.5 text-label font-semibold hover:bg-primary hover:text-on-primary pointer-coarse:min-h-11"
            >
              {filter.label}
              <IconX size={14} stroke={2.2} aria-hidden="true" />
              <span className="sr-only">Remove filter</span>
            </button>
          </li>
        ))}
      </ul>
      <Button variant="plain" size="sm" onClick={onClear}>
        Clear all
      </Button>
    </div>
  );
}
