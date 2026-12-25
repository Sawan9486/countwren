"use client";

import { IconPlus } from "@tabler/icons-react";
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { signOut } from "@/app/login/actions";
import { AppModeTag, useReading } from "@/components/reading/provider";
import type { QueueItem } from "@/components/reading/queue";
import { Button } from "@/components/ui/button";
import { Rail } from "@/components/ui/rail";
import { DropArea } from "./drop-area";
import {
  DuplicateFileCard,
  InboxCard,
  NotASampleCard,
  RejectedFileCard,
  SendingCard,
  type InboxDocument,
} from "./inbox-card";
import { InboxColumn, InboxSlot, MainFrame } from "./inbox-column";
import { SamplePicker, type SampleChoice } from "./sample-picker";

export interface WaitingDocument extends InboxDocument {
  mime: string;
  sampleId: string | null;
}

/** The list beside the open document. */
interface List {
  documents: { id: string }[];
  samples: SampleChoice[];
  /** Where its documents open, and where the list itself is. */
  documentsAt: string;
  listAt: string;
  name: string;
}
export const ListContext = createContext<List>({
  documents: [],
  samples: [],
  documentsAt: "/app/documents",
  listAt: "/app",
  name: "inbox",
});
/** The documents in the order they are on the screen, for "next" and "previous". */
export const useList = () => useContext(ListContext);

/**
 * The server lists problems first. While somebody works through the list it must not jump about, so
 * what was there keeps its place, and what is new goes on top.
 */
function useSteadyOrder(documents: WaitingDocument[]): WaitingDocument[] {
  const [order, setOrder] = useState(() => documents.map((doc) => doc.id));
  const fresh = documents.filter((doc) => !order.includes(doc.id)).map((doc) => doc.id);
  if (fresh.length > 0) setOrder([...fresh, ...order]);
  return useMemo(
    () => documents.toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
    [documents, order],
  );
}

/** Seconds since the last tick, but only while something is being read. */
function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}

export function Inbox({
  documents: listed,
  samples,
  counts,
  publicDemo,
  children,
}: {
  documents: WaitingDocument[];
  samples: SampleChoice[];
  counts: { inbox: number; ready: number };
  publicDemo: boolean;
  children: ReactNode;
}) {
  const { queue, items } = useReading();
  const documents = useSteadyOrder(listed);
  const pathname = usePathname();
  const chooser = useRef<HTMLInputElement>(null);
  const now = useNow(items.some((item) => item.state === "reading"));
  const openId = pathname.split("/")[3];

  // What was left waiting on the last visit goes on.
  useEffect(() => {
    queue.resume(
      listed
        .filter((doc) => doc.status === "uploaded")
        .map(({ id, filename, mime, sampleId }) => ({ id, filename, mime, sampleId })),
    );
  }, [queue, listed]);

  // While the queue has a card for a document, the list doesn't need a second one.
  const queued = new Map(
    items.flatMap((item) =>
      item.document && item.state !== "read" ? [[item.document.id, item] as const] : [],
    ),
  );
  const settled = documents.filter((doc) => !queued.has(doc.id));
  const flagged = documents.filter((doc) => doc.flags?.length).length;
  const value = useMemo(
    () => ({ documents, samples, documentsAt: "/app/documents", listAt: "/app", name: "inbox" }),
    [documents, samples],
  );

  return (
    <ListContext value={value}>
      <MainFrame
        rail={
          <Rail
            current="inbox"
            counts={counts}
            hideOnPhone={openId !== undefined}
            onSignOut={signOut}
          />
        }
      >
        <InboxColumn
          hideOnPhone={openId !== undefined}
          intro={
            documents.length === 0
              ? "Nothing waiting"
              : `${documents.length} to check, ${flagged} ${flagged === 1 ? "needs" : "need"} you`
          }
          progress={progressOf(items)}
          tag={<AppModeTag />}
          add={
            <Button
              size="sm"
              onClick={() => chooser.current?.click()}
              className="shrink-0 max-xl:md:hidden"
            >
              <IconPlus size={16} stroke={2.2} aria-hidden="true" />
              Add
            </Button>
          }
        >
          {items.map((item) =>
            item.state === "read" ? null : (
              <InboxSlot key={item.key}>
                <QueueCard item={item} now={now} selected={item.document?.id === openId} />
              </InboxSlot>
            ),
          )}
          {settled.map((doc, i) => (
            <InboxSlot key={doc.id}>
              <InboxCard
                document={doc}
                href={`/app/documents/${doc.id}`}
                selected={doc.id === openId}
                // The page opens the first one where there is room beside the list.
                selectedWhenWide={openId === undefined && i === 0 && items.every(isQuiet)}
              />
            </InboxSlot>
          ))}
          <InboxSlot className="xl:pt-1.5">
            <DropArea ref={chooser} onFiles={(files) => queue.addFiles(files)} />
          </InboxSlot>
          <InboxSlot className="hidden pointer-coarse:max-md:block">
            <DropArea camera onFiles={(files) => queue.addFiles(files)} />
          </InboxSlot>
          <InboxSlot className="space-y-3 px-1 text-label text-ink-muted max-xl:md:content-center">
            {publicDemo && (
              <p>
                Demo: please don&apos;t upload real documents. Uploaded files are deleted after
                24&nbsp;hours.
              </p>
            )}
            {samples.length > 0 && (
              <SamplePicker
                samples={samples}
                trigger={
                  <Button variant="quiet" size="sm">
                    Try a sample
                  </Button>
                }
              />
            )}
            <form action={signOut} className="md:hidden">
              <Button type="submit" variant="plain" size="sm" className="-ml-4">
                Sign out
              </Button>
            </form>
          </InboxSlot>
        </InboxColumn>
        {children}
      </MainFrame>
    </ListContext>
  );
}

const isQuiet = (item: QueueItem) => item.state === "read";

/** "7 of 20 read, 2 need attention", for what was added since the queue was last empty. */
function progressOf(items: QueueItem[]): string | null {
  const counted = items.filter(
    (item) => !["refused", "duplicate", "needs_key"].includes(item.state),
  );
  if (counted.length === 0) return null;
  const read = counted.filter((item) => item.state === "read");
  const attention =
    read.filter((item) => item.needsLook).length +
    counted.filter((item) => item.state === "failed").length;
  return `${read.length} of ${counted.length} read${
    attention > 0 ? `, ${attention} ${attention === 1 ? "needs" : "need"} attention` : ""
  }`;
}

function QueueCard({ item, now, selected }: { item: QueueItem; now: number; selected: boolean }) {
  const { queue, openKeyDialog } = useReading();
  const { key, filename, state, message = "", document } = item;
  const onDismiss = () => queue.dismiss(key);
  switch (state) {
    case "sending":
      return <SendingCard filename={filename} />;
    case "refused":
      return <RejectedFileCard filename={filename} reason={message} onDismiss={onDismiss} />;
    case "needs_key":
      return <NotASampleCard filename={filename} onAddKey={openKeyDialog} onDismiss={onDismiss} />;
    case "duplicate":
      return (
        <DuplicateFileCard
          filename={filename}
          message={message}
          href={`/app/documents/${item.duplicateOf}?replay=1`}
          onDismiss={onDismiss}
        />
      );
    case "failed":
      return (
        <RejectedFileCard
          filename={filename}
          reason={message}
          label={document ? "Couldn't read" : "Not added"}
          onRetry={() => queue.retry(key)}
          onDismiss={onDismiss}
        />
      );
    default:
      return (
        <InboxCard
          href={`/app/documents/${document!.id}`}
          selected={selected}
          document={{
            id: document!.id,
            filename,
            supplier: null,
            total: null,
            currency: null,
            issueDate: null,
            status: state === "reading" ? "extracting" : "uploaded",
            ...(state === "reading" && {
              elapsed: Math.max(0, Math.round((now - (item.startedAt ?? now)) / 1000)),
            }),
          }}
        />
      );
  }
}
