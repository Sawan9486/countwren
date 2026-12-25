import type { Metadata } from "next";
import Link from "next/link";
import { PastExport } from "@/components/exports/past-export";
import { AppShell } from "@/components/ui/app-shell";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth";
import { DOCUMENT_COLUMNS, LINE_COLUMNS, type Kind } from "@/lib/export/columns";
import { listExports } from "@/lib/export/exports";

export const metadata: Metadata = { title: "Exports" };

const KINDS: Record<Kind, string> = {
  text: "text",
  amount: "number",
  number: "number",
  date: "date",
  time: "date and time",
  yes_no: "true or false",
};

function ColumnMap({ title, columns }: { title: string; columns: { key: string; kind: Kind }[] }) {
  return (
    <details className="group border-t border-divider py-1">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-bold hover:text-primary">
        {title}
        <span className="text-label font-semibold text-ink-muted">
          <span className="num">{columns.length}</span> columns
        </span>
      </summary>
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 pb-3">
        {columns.map(({ key, kind }) => (
          <div key={key} className="contents">
            <dt className="num text-label wrap-anywhere">{key}</dt>
            <dd className="text-label text-ink-muted">{KINDS[kind]}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export default async function ExportsPage() {
  const user = await requireUser();
  const exports = await listExports(user);
  return (
    <AppShell current="exports" title="Exports" intro="Files you can download again for 30 days.">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {exports.length === 0 ? (
          <div className="rounded-card bg-surface">
            <EmptyState
              title="No exports yet"
              action={
                <Link href="/app/history" className={buttonClass({ variant: "quiet", size: "sm" })}>
                  Go to History
                </Link>
              }
            >
              Approve documents, then export them from History.
            </EmptyState>
          </div>
        ) : (
          <ul className="space-y-2.5" aria-label="Past exports">
            {exports.map((one) => (
              <PastExport key={one.id} export={one} />
            ))}
          </ul>
        )}
        <section className="rounded-card bg-surface px-5 pt-4 pb-2">
          <h2 className="text-md">What each file contains</h2>
          <p className="mt-1 mb-3 text-ink-muted">
            The Excel workbook has both lists, one on each sheet. A CSV has one of them. Files are
            made when you download them, from the documents as they are then.
          </p>
          <ColumnMap title="Documents" columns={DOCUMENT_COLUMNS} />
          <ColumnMap title="Line items" columns={LINE_COLUMNS} />
        </section>
      </div>
    </AppShell>
  );
}
