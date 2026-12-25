import { IconDownload } from "@tabler/icons-react";
import { buttonClass } from "@/components/ui/button";
import type { ExportRow } from "@/lib/export/exports";
import { FORMATS } from "@/lib/export/formats";
import { formatDate, formatShortDate } from "@/lib/format/dates";

/** One past export: what it was, who made it, and the file once more. */
export function PastExport({ export: one }: { export: ExportRow }) {
  const missing = one.count - one.available;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-card bg-surface p-4 pl-5">
      <div className="min-w-0">
        <h2 className="text-md">
          {one.count} {one.count === 1 ? "document" : "documents"}, {FORMATS[one.format].name}
        </h2>
        <p className="mt-0.5 text-ink-muted">
          <span className="num">{one.ref}</span>, {formatDate(one.at)}
          {one.by && `, by ${one.by}`}
        </p>
        <p className="mt-0.5 text-label text-ink-muted">
          {missing > 0
            ? `${missing} ${missing === 1 ? "has" : "have"} been reopened or deleted since. `
            : ""}
          Kept until {formatShortDate(one.until)}
        </p>
      </div>
      {one.available > 0 && (
        <a
          href={`/api/exports/${one.id}`}
          download
          className={buttonClass({ variant: "quiet", size: "sm" })}
        >
          <IconDownload size={16} stroke={2} aria-hidden="true" />
          Download
          <span className="sr-only"> {one.ref}</span>
        </a>
      )}
    </li>
  );
}
