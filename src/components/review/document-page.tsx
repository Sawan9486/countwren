import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface Mark {
  field: string;
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

const percent = (n: number) => `${n * 100}%`;

/**
 * A page with the values that were read marked on it. Marks exist only for samples, where the
 * positions were recorded when the page was made. They are never guessed.
 */
export function PageFrame({
  marks = [],
  problems = [],
  children,
}: {
  marks?: Mark[];
  /** Fields with a failing check, outlined in orange. */
  problems?: readonly string[];
  children: ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-doc bg-surface shadow-doc">
      {children}
      {marks.map((mark) => {
        const bad = problems.includes(mark.field);
        return (
          <span
            key={`${mark.field}-${mark.page}`}
            aria-hidden="true"
            className={cn(
              "absolute rounded-mark mix-blend-multiply",
              bad ? "bg-error-wash outline-[2.5px] outline-error-line" : "bg-primary-wash",
            )}
            style={{
              left: `calc(${percent(mark.x)} - 5px)`,
              top: `calc(${percent(mark.y)} - 2px)`,
              width: `calc(${percent(mark.w)} + 10px)`,
              height: `calc(${percent(mark.h)} + 4px)`,
            }}
          />
        );
      })}
    </div>
  );
}
