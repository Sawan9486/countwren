import { IconAlertCircle, IconAlertTriangle } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface FlagProps {
  severity: "error" | "warning";
  code: string;
  children: ReactNode;
  onGoToField?: () => void;
}

export function Flag({ severity, code, children, onGoToField }: FlagProps) {
  const Icon = severity === "error" ? IconAlertCircle : IconAlertTriangle;
  return (
    <div
      className={cn(
        "flex gap-3 rounded-card p-4",
        severity === "error"
          ? "bg-error-wash text-error-text"
          : "bg-warning-wash text-warning-text",
      )}
    >
      <Icon size={20} stroke={1.75} className="shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          <span className="sr-only">{severity === "error" ? "Error: " : "Warning: "}</span>
          {children}
        </p>
        <p className="mt-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <span className="num text-xs">{code}</span>
          {onGoToField && (
            <button
              type="button"
              onClick={onGoToField}
              className="min-h-6 text-label font-bold underline underline-offset-4 pointer-coarse:min-h-11"
            >
              Go to field
            </button>
          )}
        </p>
      </div>
    </div>
  );
}
