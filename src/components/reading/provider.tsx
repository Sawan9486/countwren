"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ownKey } from "@/lib/ai/byok/session";
import { Dialog } from "@/components/ui/dialog";
import { KeyForm } from "@/components/ui/key-form";
import { ModeTag, type ModeShown } from "@/components/ui/mode-tag";
import { Toast, ToastRegion, type ToastProps } from "@/components/ui/toast";
import { ReadingQueue, type QueueItem } from "./queue";

interface Reading {
  queue: ReadingQueue;
  items: QueueItem[];
  mode: ModeShown;
  /** Whether visitors may bring a key at all. */
  ownKeyAllowed: boolean;
  openKeyDialog: () => void;
  toast: (tone: ToastProps["tone"], message: ReactNode) => void;
}

const Context = createContext<Reading | null>(null);

export function useReading(): Reading {
  const value = useContext(Context);
  if (!value) throw new Error("ReadingProvider is missing");
  return value;
}

const REFUSED_KEY = "refused";

/** Holds what must outlive a page: the queue, the visitor's key, and the messages in the corner. */
export function ReadingProvider({
  serverMode,
  ownKeyAllowed,
  children,
}: {
  serverMode: "fixture" | "live";
  ownKeyAllowed: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<"closed" | "open" | typeof REFUSED_KEY>("closed");
  const [toasts, setToasts] = useState<{ id: number; tone: ToastProps["tone"]; text: ReactNode }[]>(
    [],
  );
  const [spoken, setSpoken] = useState("");
  const [queue] = useState(
    () =>
      new ReadingQueue({
        serverReadsAll: serverMode === "live",
        ownReader: ownKey.reader,
        onKeyRefused: () => {
          ownKey.forget();
          setDialog(REFUSED_KEY);
        },
        onSettled: (item) => {
          setSpoken(announce(item));
          router.refresh();
        },
      }),
  );
  // The same list for the first render: a new one would look like a change, and React would throw
  // away what the server sent of the document and draw it again.
  const items = useSyncExternalStore(queue.subscribe, queue.getItems, queue.getItems);
  const held = useSyncExternalStore(ownKey.subscribe, ownKey.isHeld, () => false);

  useEffect(() => {
    queue.start();
    return () => queue.stop();
  }, [queue]);

  // A file that misses the drop area must not open in the browser and end the queue.
  useEffect(() => {
    const over = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      if (event.defaultPrevented || !event.dataTransfer?.files.length) return;
      event.preventDefault();
      queue.addFiles([...event.dataTransfer.files]);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [queue]);

  const value = useMemo<Reading>(
    () => ({
      queue,
      items,
      mode: held ? "byok" : serverMode,
      ownKeyAllowed,
      openKeyDialog: () => setDialog("open"),
      toast: (tone, text) =>
        setToasts((now) => [...now.slice(-2), { id: Date.now() + now.length, tone, text }]),
    }),
    [queue, items, held, serverMode, ownKeyAllowed],
  );

  return (
    <Context value={value}>
      {children}
      <p aria-live="polite" className="sr-only">
        {spoken}
      </p>
      <Dialog
        open={dialog !== "closed"}
        onOpenChange={(open) => setDialog(open ? "open" : "closed")}
        title="Use your own key"
      >
        <KeyForm
          inUse={held}
          invalid={dialog === REFUSED_KEY}
          onUse={(key) => {
            ownKey.use(key);
            setDialog("closed");
            queue.keyAdded();
          }}
          onForget={() => {
            ownKey.forget();
            setDialog("closed");
          }}
        />
      </Dialog>
      <ToastRegion>
        {toasts.map(({ id, tone, text }) => (
          <Toast
            key={id}
            tone={tone}
            onClose={() => setToasts((now) => now.filter((toast) => toast.id !== id))}
          >
            {text}
          </Toast>
        ))}
      </ToastRegion>
    </Context>
  );
}

function announce(item: QueueItem): string {
  if (item.state === "read") {
    const { errors = 0 } = item;
    return `${item.filename} read, ${errors === 0 ? "no errors" : errors === 1 ? "1 error" : `${errors} errors`}`;
  }
  return item.message ? `${item.filename}: ${item.message}` : "";
}

/** The mode label with its dialog behind it. */
export function AppModeTag() {
  const { mode, ownKeyAllowed, openKeyDialog } = useReading();
  return <ModeTag mode={mode} onUseKey={ownKeyAllowed ? openKeyDialog : undefined} />;
}
