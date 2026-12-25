import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCheck,
  IconCircleCheck,
  IconCopy,
  IconDownload,
  IconEye,
  IconFileInvoice,
  IconFilter,
  IconHistory,
  IconInbox,
  IconInfoCircle,
  IconKey,
  IconKeyboard,
  IconPhoto,
  IconReceipt,
  IconRefresh,
  IconRotate,
  IconSearch,
  IconTableExport,
  IconTrash,
  IconZoomIn,
  IconZoomOut,
} from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PastExport } from "@/components/exports/past-export";
import { DropArea } from "@/components/inbox/drop-area";
import {
  DuplicateFileCard,
  InboxCard,
  NotASampleCard,
  RejectedFileCard,
  SendingCard,
} from "@/components/inbox/inbox-card";
import { statusBadge, type DocumentStatus } from "@/components/inbox/status";
import { ChecksList } from "@/components/review/checks-list";
import { DocumentViewer } from "@/components/review/document-viewer";
import { LineItemsTable } from "@/components/review/line-items-table";
import { Figure, ProblemBanner } from "@/components/review/problem-banner";
import { TotalBar } from "@/components/review/total-bar";
import { TotalsBlock } from "@/components/review/totals-block";
import { WAITING } from "@/components/styleguide/demo-documents";
import {
  ChoicesDemo,
  LinesDemo,
  InputDemo,
  MotionDemo,
  OverlayDemo,
  TableDemo,
  TableStates,
  TabsDemo,
} from "@/components/styleguide/demos";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass, IconButton } from "@/components/ui/button";
import { ConfidenceMarker } from "@/components/ui/confidence-marker";
import { EmptyState } from "@/components/ui/empty-state";
import { TextArea, TextField } from "@/components/ui/field";
import { Flag } from "@/components/ui/flag";
import { Kbd } from "@/components/ui/kbd";
import { KeyForm } from "@/components/ui/key-form";
import { ModeTag } from "@/components/ui/mode-tag";
import { FieldSkeleton, InboxCardSkeleton } from "@/components/ui/skeleton";
import { WrenMark } from "@/components/ui/wren-mark";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";
import { FIRMS } from "@/lib/samples/firms";
import { readColourTokens } from "@/lib/tokens";
import marks from "@/lib/samples/marks.json";

export const metadata: Metadata = {
  title: "Styleguide",
  robots: { index: false, follow: false },
};

const COLOUR_USE: Record<string, string> = {
  canvas: "Page background, total bar",
  surface: "Cards, fields panel, documents",
  ink: "Text",
  "ink-muted": "Secondary text, labels",
  primary: "Rail, main buttons, links, focus",
  "primary-strong": "Hover and pressed",
  "primary-wash": "Quiet buttons, values that were read",
  "on-primary": "Text on blue",
  "rail-text": "Text on the rail",
  lime: "The mark, and one small highlight",
  error: "The problem banner",
  "on-error": "Text on orange, the fix button",
  "error-line": "Outline of a failing value",
  "error-text": "Failed checks",
  "error-wash": "Error badges",
  "warning-text": "Warnings",
  "warning-wash": "Warning badges",
  "success-text": "Passing checks",
  "success-wash": "Passing badges",
  divider: "Decorative lines",
  "border-input": "Input outlines",
};

const SCALE = [
  [
    "text-3xl font-extrabold tracking-[-2px] max-sm:text-2xl max-sm:tracking-[-1px]",
    "64 / 66",
    "Checked numbers",
  ],
  ["text-2xl font-extrabold tracking-[-1px]", "38 / 42", "What it checks"],
  ["text-xl font-extrabold tracking-[-0.5px]", "25 / 30", "Inbox"],
  ["text-lg font-extrabold tracking-[-0.3px]", "21 / 26", "Check this invoice"],
  ["num text-total font-bold", "20 / 26", "$1,070.00"],
  ["text-md font-bold", "16 / 24", "The subtotal is too high"],
  ["text-base", "14 / 20", "The lines add up, but the invoice says something else."],
  ["text-label font-semibold text-ink-muted", "12.5 / 16", "Invoice number"],
  ["text-xs font-bold", "12 / 16", "All checks pass"],
];

const ICONS = [
  IconInbox,
  IconCheck,
  IconHistory,
  IconDownload,
  IconFileInvoice,
  IconReceipt,
  IconPhoto,
  IconAlertCircle,
  IconAlertTriangle,
  IconCircleCheck,
  IconInfoCircle,
  IconZoomIn,
  IconZoomOut,
  IconRotate,
  IconRefresh,
  IconTableExport,
  IconFilter,
  IconSearch,
  IconKeyboard,
  IconKey,
  IconEye,
  IconCopy,
  IconTrash,
];

const STATUSES: DocumentStatus[] = [
  "uploaded",
  "extracting",
  "failed",
  "needs_review",
  "ready",
  "exported",
  "rejected",
];

const S01_LINES = [
  ["Garden rose, white (stem)", "50", "1.35", "67.50"],
  ["Garden rose, blush (stem)", "50", "1.35", "67.50"],
  ["Spray rose, peach (stem)", "40", "0.95", "38.00"],
  ["Ranunculus, mixed (stem)", "30", "1.10", "35.00"],
  ["Eucalyptus, silver dollar (bunch)", "6", "6.50", "39.00"],
  ["Lisianthus, white (stem)", "25", "1.60", "40.00"],
].map(([description, quantity, unit_price, amount]) => ({
  description: description!,
  quantity: quantity!,
  unit_price: unit_price!,
  amount: amount!,
}));

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-5 border-t-2 border-primary-wash py-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <div>
        <h2 className="text-lg tracking-[-0.3px]">{title}</h2>
        {note && <p className="mt-1.5 max-w-prose text-ink-muted">{note}</p>}
      </div>
      <div className="min-w-0 space-y-6">{children}</div>
    </section>
  );
}

export default function Styleguide() {
  const colours = readColourTokens();
  return (
    <>
      <header className="bg-primary py-12 text-on-primary lg:py-16">
        <div className="mx-auto flex max-w-300 px-4 sm:px-8 flex-wrap items-end justify-between gap-8">
          <div>
            <WrenMark size={56} />
            <h1 className="mt-6 text-2xl tracking-[-1px] sm:text-3xl sm:tracking-[-2px]">
              Styleguide
            </h1>
            <p className="mt-3 max-w-md text-md font-medium">
              Bright, clear and quick to read, for people who check numbers all day. December 2026.
            </p>
          </div>
          <Link href="/styleguide/screen" className={buttonClass({ variant: "white", size: "lg" })}>
            Open the main screen
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-300 px-4 pb-16 sm:px-8">
        <Section
          title="Colour"
          note="Orange means something is wrong, and nothing else. Blue marks what you can act on."
        >
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {colours.map(({ name, value, onSurface, onCanvas }) => (
              <li key={name} className="flex gap-4 rounded-card bg-surface p-3">
                <div
                  className="w-20 shrink-0 rounded-input ring-1 ring-divider ring-inset"
                  style={{ background: `var(--${name})` }}
                />
                <div className="min-w-0 py-1">
                  <p className="font-bold">{name}</p>
                  <p className="text-label text-ink-muted">{COLOUR_USE[name]}</p>
                  <p className="num mt-2 text-xs">{value}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    <span className="num">{onSurface}</span> on white,{" "}
                    <span className="num">{onCanvas}</span> on canvas
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section
          title="Type"
          note="Figtree for words. JetBrains Mono for amounts, codes and dates."
        >
          <ul className="divide-y divide-divider rounded-card bg-surface px-5">
            {SCALE.map(([style, size, text]) => (
              <li key={size} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 py-4">
                <span className="num w-20 shrink-0 text-xs text-ink-muted">{size}</span>
                <span className={cn("min-w-0", style)}>{text}</span>
              </li>
            ))}
          </ul>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
            <dl className="rounded-card bg-surface p-5">
              {(
                [
                  ["GBP", "1070.00"],
                  ["USD", "1070.00"],
                  ["INR", "122168.00"],
                ] as const
              ).map(([currency, value]) => (
                <div key={currency} className="flex items-baseline justify-between py-1.5">
                  <dt className="font-semibold text-ink-muted">{currency}</dt>
                  <dd className="num text-total font-bold">{formatMoney(value, currency)}</dd>
                </div>
              ))}
            </dl>
            <div className="grid place-items-center rounded-card bg-surface p-5 text-center">
              <div>
                <p className="num text-2xl font-bold">O0 l1</p>
                <p className="mt-2 text-ink-muted">
                  The slashed zero keeps{" "}
                  <span className="num font-bold text-ink">{FIRMS.hosting.code}-88210</span>{" "}
                  readable.
                </p>
              </div>
            </div>
          </div>
        </Section>

        <Section
          title="Corners, space and shadow"
          note="One shadow, under the document and dialogs."
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["rounded-input", "11", "Inputs"],
              ["rounded-doc shadow-doc", "12", "Document"],
              ["rounded-card", "16", "Cards"],
              ["rounded-l-panel", "26", "Fields panel"],
              ["rounded-full", "Round", "Buttons, badges"],
            ].map(([shape, size, use]) => (
              <div
                key={use}
                className={cn("grid h-28 place-content-center bg-surface text-center", shape)}
              >
                <span className="num font-bold">{size}</span>
                <span className="text-label text-ink-muted">{use}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            {[4, 8, 12, 16, 20, 24, 32, 48, 64].map((size) => (
              <div key={size} className="text-center">
                <div className="rounded-mark bg-primary" style={{ width: size, height: size }} />
                <span className="num mt-1 block text-xs text-ink-muted">{size}</span>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Icons and the mark" note="Tabler, outline only.">
          <ul className="flex flex-wrap gap-2">
            {ICONS.map((Icon, i) => (
              <li key={i} className="grid size-12 place-items-center rounded-input bg-surface">
                <Icon size={20} stroke={1.75} aria-hidden="true" />
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-4">
            <WrenMark size={96} />
            <WrenMark />
            <WrenMark size={24} />
          </div>
        </Section>

        <Section title="Buttons">
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg">Approve invoice</Button>
            <Button>Read 6 documents</Button>
            <Button size="sm">Add your key</Button>
            <Button loading>Read 6 documents</Button>
            <Button disabled>Approve invoice</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="quiet">Skip</Button>
            <Button variant="quiet" loading>
              Skip
            </Button>
            <Button variant="quiet" disabled>
              Skip
            </Button>
            <Button variant="danger">Reject it</Button>
            <Button variant="plain">Clear all</Button>
            <IconButton label="Zoom in">
              <IconZoomIn size={18} stroke={1.75} />
            </IconButton>
            <IconButton label="Rotate" disabled>
              <IconRotate size={18} stroke={1.75} />
            </IconButton>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="rounded-card bg-error p-4">
              <Button variant="dark" size="sm">
                Use $1,007.00
              </Button>
            </div>
            <div className="rounded-card bg-primary p-4">
              <Button variant="white" size="sm">
                Export these
              </Button>
            </div>
            <p className="flex items-center gap-2 text-ink-muted">
              Keys: <Kbd>A</Kbd> approve <Kbd>J</Kbd> next <Kbd>?</Kbd> all
            </p>
          </div>
        </Section>

        <Section title="Fields">
          <div className="grid gap-x-4 gap-y-5 rounded-card bg-surface p-5 sm:grid-cols-2 xl:grid-cols-3">
            <TextField label="Default" defaultValue={FIRMS.courier.name} autoComplete="off" />
            <TextField
              label="Edited"
              edited
              mono
              defaultValue={`${FIRMS.courier.code}-3391`}
              autoComplete="off"
            />
            <TextField label="Read-only" readOnly defaultValue="US dollar" />
            <TextField
              label="Doubtful"
              mono
              defaultValue="14 Nov 2026"
              autoComplete="off"
              lowConfidence="Low confidence (0.71). Check it against the document."
            />
            <TextField
              label="Wrong"
              mono
              defaultValue="$1,070.00"
              autoComplete="off"
              error="Doesn't match the lines"
            />
            <TextField label="Empty" placeholder="Not on the document" autoComplete="off" />
            <InputDemo />
            <TextArea label="Longer text" placeholder="Supplier confirmed the typo by email" />
          </div>
          <ConfidenceMarker value={0.71} />
        </Section>

        <Section
          title="Problems and checks"
          note="The problem comes first, in one plain sentence, with one button that fixes it."
        >
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <div className="space-y-4 rounded-card bg-surface p-5">
              <ProblemBanner title={"The subtotal is $63.00 too high"} fixLabel="Use $1,007.00">
                The lines add up to <Figure>$1,007.00</Figure>, but the invoice says{" "}
                <Figure>$1,070.00</Figure>.
              </ProblemBanner>
              <TotalsBlock
                currency="USD"
                rows={[
                  { label: "Subtotal", computed: "1007.00", printed: "1070.00" },
                  { label: "Tax", computed: "0.00", printed: "0.00" },
                  { label: "Total", computed: "1070.00", printed: "1070.00" },
                ]}
              />
              <TotalBar value="1070.00" currency="USD" />
            </div>
            <div className="space-y-4 rounded-card bg-surface p-5">
              <ProblemBanner severity="warning" title={"The date is hard to read"}>
                It was read as <Figure>14 Nov 2026</Figure>. Check it against the photo.
              </ProblemBanner>
              <ChecksList
                checks={[
                  { label: "Line items match the subtotal", result: "fail", detail: "$63.00 off" },
                  { label: "Subtotal plus tax is the total", result: "pass" },
                  { label: "The date is clear", result: "look" },
                  { label: "Due date is after the invoice date", result: "skipped" },
                ]}
              />
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Flag severity="error" code="LINES_SUBTOTAL">
              Sum of lines 1,007.00. Printed subtotal 1,070.00. Difference 63.00.
            </Flag>
            <Flag severity="warning" code="LOW_CONFIDENCE">
              Low confidence on issue date (0.71). Check it against the document.
            </Flag>
          </div>
        </Section>

        <Section title="Line items" note="When a line doesn't multiply out, both amounts show.">
          <div className="rounded-card bg-surface p-5">
            <LineItemsTable lines={S01_LINES} currency="USD" />
            <h3 className="mt-8 mb-3 text-md">For editing, wide and narrow</h3>
            <LinesDemo lines={S01_LINES} />
          </div>
        </Section>

        <Section title="Badges and inbox cards">
          <div className="flex flex-wrap gap-2">
            {STATUSES.map((status) => {
              const { tone, label } = statusBadge(status);
              return (
                <Badge key={status} tone={tone}>
                  {label}
                </Badge>
              );
            })}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {WAITING.slice(0, 6).map((doc, i) => (
              <InboxCard key={doc.id} document={doc} href="/styleguide/screen" selected={i === 0} />
            ))}
            <InboxCard
              href="/styleguide"
              document={{
                id: "reading",
                filename: `S08-${FIRMS.stationer.slug}-${FIRMS.stationer.code}-24117.pdf`,
                supplier: null,
                total: null,
                currency: null,
                issueDate: null,
                status: "extracting",
                elapsed: 12,
              }}
            />
            <InboxCardSkeleton />
          </div>
        </Section>

        <Section
          title="Drop area"
          note="Dashed on purpose: it is the one place you can drop things."
        >
          <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <DropArea />
            <DropArea initialOver />
            <DropArea uploading={6} />
            <RejectedFileCard
              filename="IMG_2291.heic"
              reason="HEIC photos aren't supported yet. Export as JPEG and try again."
            />
            <NotASampleCard filename="invoice-0093.pdf" />
            <SendingCard filename="invoice-0094.pdf" />
            <DuplicateFileCard
              filename="invoice-0031.pdf"
              message="Already uploaded on 12 Nov as D-0031."
              href="/styleguide/screen"
            />
          </div>
        </Section>

        <Section title="Choices" note="The export dialog and the client menu use these.">
          <ChoicesDemo />
        </Section>

        <Section title="Tables, tabs and filters">
          <TabsDemo />
          <TableDemo />
          <TableStates />
          <ul className="grid gap-3 lg:grid-cols-2">
            <PastExport
              export={{
                id: "styleguide",
                ref: "EX-0002",
                format: "xlsx",
                count: 6,
                available: 5,
                by: "Ruth",
                at: "2026-11-12T10:00:00Z",
                until: "2026-12-12T10:00:00Z",
              }}
            />
          </ul>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-card bg-surface">
              <EmptyState title="Nothing waiting" action={<Button size="sm">Try a sample</Button>}>
                Add documents, or try a sample.
              </EmptyState>
            </div>
            <div className="grid grid-cols-2 content-start gap-4 rounded-card bg-surface p-5">
              <FieldSkeleton />
              <FieldSkeleton />
              <FieldSkeleton />
              <FieldSkeleton />
            </div>
          </div>
        </Section>

        <Section title="Document" note="Marks show only where a sample's positions are known.">
          <div className="max-w-140">
            <DocumentViewer
              filename="S03.pdf"
              source={{
                kind: "pictures",
                pages: ["/samples/pages/S03-1.webp"],
                marks: marks.S03.filter((mark) => !mark.field.startsWith("line_items")),
              }}
              problems={["subtotal"]}
            />
          </div>
        </Section>

        <Section title="Demo mode">
          <div className="flex flex-wrap items-center gap-3">
            <ModeTag mode="fixture" />
            <ModeTag mode="byok" />
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <div className="rounded-card bg-surface p-5">
              <KeyForm />
            </div>
            <div className="space-y-4">
              <div className="rounded-card bg-surface p-5">
                <KeyForm invalid defaultValue="not-a-real-key" />
              </div>
            </div>
          </div>
        </Section>

        <Section
          title="Dialogs and motion"
          note="Motion only where something changed. With reduced motion, it's instant."
        >
          <OverlayDemo />
          <MotionDemo />
        </Section>
      </main>
    </>
  );
}
