import { IconX } from "@tabler/icons-react";
import Link from "next/link";
import { IconButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import type { ReactNode } from "react";
import { formatShortDate } from "@/lib/format/dates";
import { formatMoney } from "@/lib/format/money";
import { statusBadge, type DocumentStatus, type FlagSummary } from "./status";

export interface InboxDocument {
  id: string;
  filename: string;
  supplier: string | null;
  total: string | null;
  currency: string | null;
  issueDate: string | null;
  status: DocumentStatus;
  flags?: FlagSummary[];
  /** Seconds since reading started. */
  elapsed?: number;
}

export function InboxCard({
  document: doc,
  href,
  selected,
  selectedWhenWide,
}: {
  document: InboxDocument;
  href: string;
  selected?: boolean;
  /** Open beside the list, which only happens where there is room for both. */
  selectedWhenWide?: boolean;
}) {
  const { tone, label } = statusBadge(doc.status, doc.flags);
  return (
    <Link
      href={href}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "block rounded-card bg-surface px-4 py-3.5 transition-shadow duration-150",
        selected
          ? "ring-[2.5px] ring-primary"
          : "hover:ring-[2.5px] hover:ring-primary/35 active:ring-primary",
        selectedWhenWide && "md:ring-[2.5px] md:ring-primary",
      )}
    >
      <span className="flex items-baseline justify-between gap-3 font-bold">
        <span className="min-w-0 text-balance wrap-anywhere">{doc.supplier ?? doc.filename}</span>
        {doc.total !== null && (
          <span className="num shrink-0">{formatMoney(doc.total, doc.currency)}</span>
        )}
      </span>
      <span className="mt-2 flex items-center justify-between gap-3">
        <span className="text-label text-ink-muted">
          {doc.elapsed !== undefined ? (
            <>
              <span className="num">{doc.elapsed}</span> s
            </>
          ) : doc.total === null && doc.supplier === null ? (
            "Not read yet"
          ) : doc.issueDate ? (
            formatShortDate(doc.issueDate)
          ) : (
            "No date"
          )}
        </span>
        <Badge tone={tone}>{label}</Badge>
      </span>
    </Link>
  );
}

/** A file that isn't a normal card: on its way, refused, or already here. */
function FileCard({
  filename,
  badge,
  children,
  action,
  onDismiss,
}: {
  filename: string;
  badge: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <div className="rounded-card bg-surface px-4 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0 font-bold wrap-anywhere">{filename}</span>
        {badge}
      </div>
      {/* Without a button the cross stands beside the sentence, not under it. */}
      <div className={cn(!action && "flex items-end justify-between gap-3")}>
        <div className="min-w-0">{children}</div>
        {(action || onDismiss) && (
          <div className={cn("flex items-center justify-between gap-3", !!action && "mt-3")}>
            {action}
            {onDismiss && (
              <IconButton
                label={`Take ${filename} off the list`}
                onClick={onDismiss}
                className="-my-1 -mr-1.5"
              >
                <IconX size={16} stroke={2} />
              </IconButton>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const small =
  "inline-flex min-h-9 items-center rounded-full bg-primary-wash px-4 text-label font-bold text-primary hover:bg-primary hover:text-on-primary pointer-coarse:min-h-11";

/** A file that can't be read in demo mode. Nothing is wrong with it, so nothing is orange. */
export function NotASampleCard({
  filename,
  onAddKey,
  onDismiss,
}: {
  filename: string;
  onAddKey?: () => void;
  onDismiss?: () => void;
}) {
  return (
    <FileCard
      filename={filename}
      badge={<Badge tone="muted">Not read</Badge>}
      onDismiss={onDismiss}
      action={
        <button type="button" onClick={onAddKey} className={small}>
          Add your key
        </button>
      }
    >
      <p className="mt-2 text-label text-ink-muted">
        This file isn&apos;t one of the 19 samples. In demo mode Countwren reads only the samples.
        Add your own Anthropic key to read your own documents.
      </p>
    </FileCard>
  );
}

/** A file that was refused, or couldn't be read, with the reason. */
export function RejectedFileCard({
  filename,
  reason,
  label = "Not added",
  onRetry,
  onDismiss,
}: {
  filename: string;
  reason: string;
  label?: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}) {
  return (
    <FileCard
      filename={filename}
      badge={<Badge tone="error">{label}</Badge>}
      onDismiss={onDismiss}
      action={
        onRetry && (
          <button type="button" onClick={onRetry} className={small}>
            Try again
          </button>
        )
      }
    >
      <p className="mt-2 text-label font-semibold text-error-text">{reason}</p>
    </FileCard>
  );
}

/** A file on its way to the server. */
export const SendingCard = ({ filename }: { filename: string }) => (
  <FileCard filename={filename} badge={<Badge tone="blue">Adding…</Badge>} />
);

/** A file that is here already, with a way to it. */
export function DuplicateFileCard({
  filename,
  message,
  href,
  onDismiss,
}: {
  filename: string;
  message: string;
  href: string;
  onDismiss?: () => void;
}) {
  return (
    <FileCard
      filename={filename}
      badge={<Badge tone="blue">Here already</Badge>}
      onDismiss={onDismiss}
      action={
        <Link href={href} className={small}>
          Open it
        </Link>
      }
    >
      <p className="mt-2 text-label text-ink-muted">{message}</p>
    </FileCard>
  );
}
