"use client";

import { IconDots } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useList } from "@/components/inbox/inbox";
import { AppModeTag, useReading } from "@/components/reading/provider";
import { Button, IconButton } from "@/components/ui/button";
import { MenuItem, Popover } from "@/components/ui/popover";
import { FieldSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { formatShortDate } from "@/lib/format/dates";
import { formatMoney } from "@/lib/format/money";
import type { ReviewDocument } from "@/lib/review/document";
import { checkRows, editAt, nounOf, sumsWereChecked, type Action } from "@/lib/review/problems";
import { computedTotal } from "@/lib/validation/rules/grand-total";
import { lineAmounts, sum, taxOf } from "@/lib/validation/maths";
import type { CheckedDocument } from "@/lib/validation";
import { ApproveButton } from "./approve-button";
import { ChecksList } from "./checks-list";
import { ClientPicker } from "./client-picker";
import type { Mark } from "./document-page";
import { DocumentViewer, type DocumentSource } from "./document-viewer";
import { FieldsForm, MoreFields } from "./fields-form";
import { LineItemsTable } from "./line-items-table";
import { LinesEditor } from "./lines-editor";
import { FirstProblem, OtherProblems } from "./problem-panel";
import { REASONS, RejectDialog, type RejectReason } from "./reject-dialog";
import { ReviewLayout, type ReviewTab } from "./review-layout";
import { ShortcutsDialog, useShortcuts } from "./shortcuts";
import { TotalBar } from "./total-bar";
import { TotalsBlock, type TotalsRow } from "./totals-block";
import { useReview } from "./use-review";

const FEW_LINES = 6;

interface Props {
  document: ReviewDocument;
  marks: Mark[];
  /** The list is showing on phones: this document only opens beside it, where there is room. */
  hideOnPhone?: boolean;
  /** Show the saved reading arriving once more, for this long. */
  replayMs?: number;
}

const sourceOf = (doc: ReviewDocument, marks: Mark[]): DocumentSource => {
  if (doc.sampleId)
    return {
      kind: "pictures",
      pages: Array.from(
        { length: doc.pageCount },
        (_, i) => `/samples/pages/${doc.sampleId}-${i + 1}.webp`,
      ),
      marks,
    };
  const url = `/api/documents/${doc.id}/file`;
  return doc.mime === "application/pdf"
    ? { kind: "pdf", url, pageCount: doc.pageCount }
    : { kind: "pictures", pages: [`${url}?variant=preview`] };
};

/** Where to go from this document: the ones before and after it in the inbox. */
function useNeighbours(id: string) {
  const { documents, documentsAt, listAt } = useList();
  const at = documents.findIndex((doc) => doc.id === id);
  const others = documents.filter((doc) => doc.id !== id);
  const next = at < 0 ? others[0] : (documents[at + 1] ?? others[0]);
  const previous = at > 0 ? documents[at - 1] : undefined;
  return { next: next?.id, previous: previous?.id, documentsAt, listAt };
}

export function Review(props: Props) {
  const { document, replayMs = 0 } = props;
  const [replaying, setReplaying] = useState(replayMs > 0);
  useEffect(() => {
    if (!replaying) return;
    const timer = setTimeout(() => setReplaying(false), replayMs);
    return () => clearTimeout(timer);
  }, [replaying, replayMs]);

  if (replaying)
    return (
      <Unread {...props} title="Reading this document">
        <Progress note="This sample is already in the demo, so this is its saved reading." />
      </Unread>
    );
  if (["uploaded", "extracting", "failed"].includes(document.status)) return <NotRead {...props} />;
  return <Editor {...props} replayed={props.replayMs !== undefined} />;
}

/** The document beside a panel that says why there are no fields yet. */
function Unread({
  document,
  marks,
  hideOnPhone,
  title,
  children,
}: Props & { title: string; children: ReactNode }) {
  const [tab, setTab] = useState<ReviewTab>("fields");
  return (
    <ReviewLayout
      filename={document.filename}
      tab={tab}
      onTab={setTab}
      hideOnPhone={hideOnPhone}
      viewer={
        <DocumentViewer
          filename={document.filename}
          source={sourceOf(document, document.extracted ? marks : [])}
        />
      }
      fields={
        <>
          <h2 className="text-lg tracking-[-0.3px]">{title}</h2>
          <div className="mt-3">{children}</div>
        </>
      }
    />
  );
}

function Progress({ since, note }: { since?: number; note?: string }) {
  const [start] = useState(() => since ?? Date.now());
  const [now, setNow] = useState(start);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  return (
    <>
      <p role="status">{note ?? "Its values appear here in a moment."}</p>
      <p aria-hidden="true" className="mt-1 font-semibold text-primary">
        Reading… <span className="num">{Math.max(0, Math.floor((now - start) / 1000))}</span> s
      </p>
      <div className="mt-5 space-y-4" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <FieldSkeleton key={i} />
        ))}
      </div>
    </>
  );
}

function NotRead(props: Props) {
  const { document } = props;
  const router = useRouter();
  const { queue, items, mode, ownKeyAllowed, openKeyDialog, toast } = useReading();
  const [busy, setBusy] = useState(false);
  const item = items.find((one) => one.document?.id === document.id);
  const reading = item
    ? ["waiting", "reading"].includes(item.state)
    : document.status === "extracting";

  // Somebody else's tab is reading it, so ask now and then.
  const elsewhere = document.status === "extracting" && item?.state !== "reading";
  useEffect(() => {
    if (!elsewhere) return;
    const timer = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(timer);
  }, [elsewhere, router]);

  if (reading)
    return (
      <Unread {...props} title="Reading this document">
        <Progress key={item?.startedAt} since={item?.startedAt} />
      </Unread>
    );

  const canRead = document.sampleId !== null || mode !== "fixture";
  const read = () =>
    queue.readDocument({
      id: document.id,
      filename: document.filename,
      mime: document.mime,
      sampleId: document.sampleId,
    });
  async function byHand() {
    setBusy(true);
    const response = await fetch(`/api/documents/${document.id}`, { method: "PATCH", body: "{}" });
    setBusy(false);
    if (response.ok) router.refresh();
    else toast("error", "That didn't work. Try again in a moment.");
  }
  const failed = document.status === "failed";
  return (
    <Unread {...props} title={failed ? "This couldn't be read" : "Not read yet"}>
      <p>
        {item?.message ??
          (failed
            ? "This document couldn't be read, so nothing has been checked."
            : canRead
              ? "This document hasn't been read yet."
              : "This document hasn't been read yet. It isn't one of the 19 samples, so it needs your own Anthropic key.")}
      </p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        {canRead ? (
          <Button onClick={read}>{failed ? "Try again" : "Read it now"}</Button>
        ) : (
          ownKeyAllowed && <Button onClick={openKeyDialog}>Add your key</Button>
        )}
        {failed && (
          <Button variant="quiet" loading={busy} onClick={() => void byHand()}>
            Enter the fields by hand
          </Button>
        )}
      </div>
    </Unread>
  );
}

const totalsOf = (doc: CheckedDocument): TotalsRow[] => {
  const lines = lineAmounts(doc);
  const taxes = doc.tax_lines.map((line) => line.amount);
  return [
    { label: "Lines", computed: lines && sum(lines).toFixed(2), printed: doc.subtotal },
    {
      label: "Tax",
      computed:
        taxes.length > 0 && taxes.every((amount) => amount !== null) ? sum(taxes).toFixed(2) : null,
      printed: doc.tax_total ?? taxOf(doc)?.toFixed(2) ?? null,
    },
    { label: "Total", computed: computedTotal(doc)?.toFixed(2) ?? null, printed: doc.total },
  ];
};

function Editor({ document, marks, hideOnPhone, replayed }: Props & { replayed: boolean }) {
  const router = useRouter();
  const { toast } = useReading();
  const { next, previous, documentsAt, listAt } = useNeighbours(document.id);
  const readOnly = document.status !== "needs_review";
  const refresh = useCallback(() => router.refresh(), [router]);
  const review = useReview(document, refresh);
  const { values, checked, flags } = review;

  const [tab, setTab] = useState<ReviewTab>("fields");
  const [allLines, setAllLines] = useState(false);
  const [plainTable, setPlainTable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [rejecting, setRejecting] = useState<RejectReason | undefined | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  /** The field somebody asked for, and how often, so that asking twice works. */
  const [wanted, setWanted] = useState<{ field: string; count: number } | null>(null);
  const roomy = useRoomy();
  const wideLines = allLines && roomy && !plainTable;

  const errors = flags.filter((flag) => flag.severity === "error");
  const [first, ...others] = flags;
  const problemFields = useMemo(
    () => flags.filter((flag) => flag.severity === "error").flatMap((flag) => flag.fields),
    [flags],
  );
  const noun = nounOf(values);

  const goTo = useCallback((field: string) => {
    setTab("fields");
    const line = /^line_items\.(\d+)/.exec(field);
    if (line) setPlainTable(false);
    if (line && Number(line[1]) >= FEW_LINES) setAllLines(true);
    setWanted((now) => ({ field, count: (now?.count ?? 0) + 1 }));
  }, []);
  const lastWanted = useRef(wanted);
  useEffect(() => {
    if (!wanted || wanted === lastWanted.current) return;
    lastWanted.current = wanted;
    const { field } = wanted;
    const target =
      window.document.querySelector<HTMLElement>(`[data-field="${field}"]`) ??
      window.document.querySelector<HTMLElement>(`[data-field^="${field}."]`);
    target?.focus();
    if (target instanceof HTMLInputElement) target.select();
    target?.scrollIntoView({ block: "center" });
  });

  function act(action: Action) {
    switch (action.do) {
      case "use":
        return review.change(editAt(values, action.field, action.value));
      case "go":
        return goTo(action.field);
      case "open":
        return router.push(`/app/documents/${action.id}`);
      case "reject":
        return setRejecting(action.reason);
    }
  }

  /** Approve, reject or reopen: first everything is saved, then the server decides. */
  async function decide(what: "approve" | "reject" | "reopen", body: object, done: ReactNode) {
    if (busy) return;
    setBusy(true);
    try {
      if (!(await review.flush())) return toast("error", "Your last change isn't saved yet.");
      const response = await fetch(`/api/documents/${document.id}/${what}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const { error } = (await response.json()) as { error?: { message: string } };
        toast("error", error?.message ?? "That didn't work. Try again in a moment.");
        return router.refresh();
      }
      toast("success", done);
      if (what === "reopen") router.push(`/app/documents/${document.id}`);
      else router.push(next ? `${documentsAt}/${next}` : listAt);
      router.refresh();
    } catch {
      toast("error", "The connection was lost. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const undo = (
    <button
      type="button"
      className="font-bold text-primary underline underline-offset-4 pointer-coarse:min-h-11"
      onClick={() =>
        void fetch(`/api/documents/${document.id}/reopen`, { method: "POST", body: "{}" }).then(
          (response) => {
            if (!response.ok) return toast("error", "That can't be undone any more.");
            router.push(`/app/documents/${document.id}`);
            router.refresh();
          },
          () => toast("error", "The connection was lost. Try again."),
        )
      }
    >
      Undo
    </button>
  );
  const approve = (overrideNote?: string) =>
    void decide(
      "approve",
      overrideNote ? { overrideNote } : {},
      <>
        {document.ref} is approved. {undo}
      </>,
    );
  const reject = (reason: RejectReason, note: string) => {
    setRejecting(null);
    void decide(
      "reject",
      { reason, ...(note && { note }) },
      <>
        {document.ref} is rejected. {undo}
      </>,
    );
  };
  const open = (id: string | undefined) => id && router.push(`${documentsAt}/${id}`);

  useShortcuts({
    j: () => open(next),
    k: () => open(previous),
    "?": () => setHelpOpen(true),
    ...(!readOnly && {
      a: () => (errors.length > 0 ? setNoteOpen(true) : approve()),
      r: () => setRejecting(undefined),
      e: () => goTo(first?.fields[0] ?? "supplier.name"),
    }),
  });

  const lines = values.line_items;
  const manyLines = lines.length > FEW_LINES;
  const hasMore = lines.some((line) => line.code !== null || line.tax_rate !== null);
  const editor = (wide: boolean) => (
    <LinesEditor
      lines={lines}
      currency={values.currency}
      flags={flags}
      wide={wide}
      limit={!wide && !allLines ? FEW_LINES : undefined}
      onChange={(line_items) => review.change({ line_items })}
      onPreview={(line_items) => review.preview(line_items ? { line_items } : null)}
    />
  );
  const form = {
    values,
    checked,
    flags,
    readOnly,
    edited: review.edited,
    onChange: review.change,
    onPreview: review.preview,
  };

  return (
    <ReviewLayout
      filename={document.filename}
      tab={tab}
      onTab={setTab}
      hideOnPhone={hideOnPhone}
      total={<TotalBar value={review.shown.total} currency={values.currency} />}
      viewer={
        <>
          {wideLines && (
            <section
              aria-label="All lines"
              className="flex min-h-0 animate-[rise_220ms_ease-out] flex-col xl:flex-1"
            >
              <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-4 md:px-5 xl:px-6 xl:pt-6">
                <h2 className="text-lg tracking-[-0.3px]">
                  {manyLines ? `All ${lines.length} lines` : "Lines"}
                </h2>
                <Button variant="white" size="sm" onClick={() => setAllLines(false)}>
                  Back to the page
                </Button>
              </div>
              <div className="overflow-y-auto px-4 pb-10 md:px-5 xl:min-h-0 xl:flex-1 xl:px-6">
                <div className="rounded-card bg-surface p-4">{editor(true)}</div>
              </div>
            </section>
          )}
          <div className={cn("contents", wideLines && "[&>*]:hidden")}>
            <DocumentViewer
              source={sourceOf(document, marks)}
              filename={document.filename}
              problems={problemFields}
              focus={wanted?.field ?? null}
            />
          </div>
        </>
      }
      fields={
        <>
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="pt-0.5">
              <h2 className="text-lg tracking-[-0.3px]">
                {readOnly ? STATUS[document.status] : `Check this ${noun}`}
              </h2>
              <ClientPicker document={document} readOnly={readOnly} />
              <SaveNote state={review.saveState} problem={review.problem} onRetry={review.flush} />
            </div>
            <Popover
              compact
              label="More actions"
              trigger={
                <IconButton label="More actions" className="bg-primary-wash text-primary">
                  <IconDots size={20} stroke={2} />
                </IconButton>
              }
            >
              <MenuItem disabled={!previous} onClick={() => open(previous)}>
                Previous document
              </MenuItem>
              <MenuItem disabled={!next} onClick={() => open(next)}>
                Next document
              </MenuItem>
              {!readOnly && (
                <MenuItem onClick={() => setRejecting(undefined)}>Reject this {noun}</MenuItem>
              )}
              <MenuItem onClick={() => setHelpOpen(true)}>Keyboard shortcuts</MenuItem>
            </Popover>
          </div>
          {replayed && (
            <p className="mb-4 rounded-card bg-primary-wash px-4 py-3">
              This sample is already in the demo as <span className="num">{document.ref}</span>. You
              just saw its saved reading again.
            </p>
          )}
          {readOnly && <Decision document={document} />}
          {first && (
            <FirstProblem
              flag={first}
              others={others.length}
              doc={checked}
              readOnly={readOnly}
              onAction={act}
            />
          )}
          <div className="mt-5">
            <FieldsForm {...form} />
          </div>
          <MoreFields {...form} wanted={wanted} />

          <h3 className="mt-6 mb-2 text-md">Checks</h3>
          <OtherProblems flags={others} onGo={goTo} />
          {flags.length === 0 && (
            <p className="mb-1 font-semibold text-success-text">
              {sumsWereChecked(checked)
                ? "Checks pass: lines, tax and total add up."
                : "Nothing looks wrong in what could be checked."}
            </p>
          )}
          <ChecksList
            checks={checkRows(checked, flags).map(({ field, ...row }) => ({
              ...row,
              ...(field && !readOnly && { onOpen: () => goTo(field) }),
            }))}
          />
          <h3 className="mt-6 mb-2 text-md">Totals</h3>
          <TotalsBlock rows={totalsOf(checked)} currency={values.currency} />

          <div className="mt-6 mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h3 className="text-md">
              {lines.length} {lines.length === 1 ? "line" : "lines"}
            </h3>
            {!readOnly && lines.length > 0 && (
              <button type="button" className={link} onClick={() => setPlainTable(!plainTable)}>
                {plainTable ? "Edit the lines" : "Simple table"}
              </button>
            )}
          </div>
          {readOnly || plainTable ? (
            <LineItemsTable lines={lines} currency={values.currency} compact />
          ) : wideLines ? (
            <p>
              The lines are open beside this panel.{" "}
              <button type="button" className={link} onClick={() => setAllLines(false)}>
                Bring them back
              </button>
            </p>
          ) : (
            <>
              {editor(false)}
              {(manyLines || (roomy && hasMore)) && (
                <Button
                  variant="quiet"
                  size="sm"
                  className="mt-3"
                  onClick={() => setAllLines(!allLines)}
                >
                  {allLines
                    ? "Show fewer lines"
                    : manyLines
                      ? `Open all ${lines.length} lines`
                      : "Show codes and tax rates"}
                </Button>
              )}
            </>
          )}
          {document.issues.length > 0 && (
            <>
              <h3 className="mt-6 mb-1 text-md">Notes from the reading</h3>
              <ul className="list-disc space-y-1 pl-4">
                {document.issues.map((issue, i) => (
                  <li key={i}>{issue.note}</li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-6 border-t border-divider pt-4 text-label text-ink-muted">
            <CostLine reading={document.reading} />
            {flags.some((flag) => flag.code === "LOW_CONFIDENCE") &&
              " Confidence is the model's own estimate, not a guarantee. The checks above are calculated."}
          </p>
          <RejectDialog
            reason={rejecting}
            onReason={setRejecting}
            onClose={() => setRejecting(null)}
            onReject={reject}
          />
          <ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} />
        </>
      }
      actions={
        <>
          {/* Beside the list the label stands above it. On phones this is its only place. */}
          <div className="mb-2 md:hidden [&>button]:min-h-8! [&>button]:px-0">
            <AppModeTag />
          </div>
          <div className="flex gap-2.5">
            {readOnly ? (
              <Button
                variant="quiet"
                size="lg"
                className="flex-1"
                loading={busy}
                onClick={() => void decide("reopen", {}, <>{document.ref} is back in the inbox.</>)}
              >
                Reopen
              </Button>
            ) : (
              <>
                <Button
                  variant="quiet"
                  size="lg"
                  className="flex-1"
                  disabled={!next}
                  onClick={() => open(next)}
                >
                  Skip
                </Button>
                <ApproveButton
                  errors={errors.length}
                  noun={noun === "document" ? "it" : noun}
                  busy={busy}
                  open={noteOpen}
                  onOpenChange={setNoteOpen}
                  onApprove={approve}
                />
              </>
            )}
          </div>
        </>
      }
    />
  );
}

const link =
  "font-semibold text-primary underline-offset-4 hover:underline pointer-coarse:min-h-11";

const STATUS: Partial<Record<ReviewDocument["status"], string>> = {
  ready: "Approved",
  exported: "Exported",
  rejected: "Rejected",
};

function SaveNote({
  state,
  problem,
  onRetry,
}: {
  state: ReturnType<typeof useReview>["saveState"];
  problem: string | null;
  onRetry: () => Promise<boolean>;
}) {
  if (state === "failed")
    return (
      <p role="alert" className="mt-0.5 text-label font-semibold text-error-text">
        {problem}{" "}
        <button type="button" className="font-bold underline" onClick={() => void onRetry()}>
          Try again
        </button>
      </p>
    );
  return (
    <p role="status" className="mt-0.5 min-h-4 text-label font-medium text-ink-muted">
      {state === "saved" ? "Saved" : state === "saving" || state === "waiting" ? "Saving…" : ""}
    </p>
  );
}

/** How a finished document ended, and the note that was left. */
function Decision({ document }: { document: ReviewDocument }) {
  const { approvedAt, overrideNote, rejectReason } = document;
  return (
    <div className="mb-4 rounded-card bg-canvas px-4 py-3">
      <p className="font-medium">
        {approvedAt && `Approved on ${formatShortDate(approvedAt)}. `}
        {rejectReason && `Rejected: ${REASONS[rejectReason].toLowerCase()}. `}
        Reopen it to make changes.
      </p>
      {overrideNote && <p className="mt-1">Note: {overrideNote}</p>}
    </div>
  );
}

function CostLine({ reading }: { reading: ReviewDocument["reading"] }) {
  if (!reading) return "Entered by hand.";
  const cost = <span className="num">{formatMoney(reading.estLiveCostUsd, "USD")}</span>;
  const seconds = <span className="num">{Math.round(reading.durationMs / 1000)}</span>;
  if (reading.mode === "fixture")
    return (
      <>
        Read from a sample result, which cost nothing. Reading it live costs about {cost}{" "}
        (estimate).
      </>
    );
  if (reading.mode === "byok")
    return (
      <>
        Read with your own key in {seconds} s. Anthropic bills you about {cost} (estimate).
      </>
    );
  return (
    <>
      Read in {seconds} s for {cost}.
    </>
  );
}

/** Room for the lines beside the panel. */
function useRoomy(): boolean {
  const [roomy, setRoomy] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 64rem)");
    const change = () => setRoomy(query.matches);
    change();
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  return roomy;
}
