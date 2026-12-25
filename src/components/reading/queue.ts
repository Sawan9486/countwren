import type { ExtractionAdapter } from "@/lib/ai/adapter";
import { MAX_FILE_BYTES, MAX_FILE_SIZE, MAX_FILES } from "@/lib/files/limits";
import type { UploadResult } from "@/lib/uploads";
import { shrinkPhoto } from "./shrink";

export interface Waiting {
  id: string;
  filename: string;
  mime: string;
  sampleId: string | null;
}

export type ItemState =
  "sending" | "waiting" | "reading" | "read" | "failed" | "needs_key" | "refused" | "duplicate";

export interface QueueItem {
  key: string;
  filename: string;
  state: ItemState;
  /** Set once the server knows the file. */
  document: Waiting | null;
  startedAt?: number;
  /** Why it was refused, or couldn't be read. */
  message?: string;
  /** For a file that is in the app already. */
  duplicateOf?: string;
  errors?: number;
  needsLook?: boolean;
}

interface Hooks {
  /** How the server reads: everything in live mode, only the samples in the demo. */
  serverReadsAll: boolean;
  /** The reader that holds the visitor's own key, if there is one. */
  ownReader: () => ExtractionAdapter | null;
  /** The AI service didn't accept the key. */
  onKeyRefused: () => void;
  /** Something changed on the server, so the lists have to be fetched again. */
  onSettled: (item: QueueItem) => void;
}

const AT_ONCE = 3;
/** The server gives up on a reading after this long, and so does the browser. */
const TOO_LONG_MS = 180_000;
const NO_KEY =
  "This file isn't one of the 19 samples. In demo mode Countwren reads only the samples. Add your own Anthropic key to read your own documents.";
const OFFLINE = "The connection was lost. Check it and try again.";
const WITH_KEY: Record<string, string> = {
  busy: "Anthropic is busy, or your key has reached its limit. Try again in a minute.",
  timeout: "Reading took too long. Try again, or enter the fields by hand.",
  offline: "This browser couldn't reach Anthropic. Check your connection and try again.",
  bad_request:
    "Anthropic refused this request. Check that your account has credit, then try again.",
  bad_model: "Your key can't use the model this demo needs. Check your Anthropic account.",
};
const NOT_NOW =
  "Reading isn't working right now. Try again in a minute, or enter the fields by hand.";

type Outcome =
  | { ok: true; flags: { severity: string }[] }
  | { ok: false; code: string; message: string; retryAfter?: number };

/** Adds files one by one and reads up to three documents at a time. It lives as long as the tab. */
export class ReadingQueue {
  private items: QueueItem[] = [];
  private files = new Map<string, { file: File; batchId: string }>();
  private tries = new Map<string, number>();
  private listeners = new Set<() => void>();
  private sending = false;
  private count = 0;
  private stopped = false;
  private hooks: Hooks;

  constructor(hooks: Hooks) {
    this.hooks = hooks;
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly getItems = () => this.items;

  /** Nothing new starts after this. What is on its way is finished by the server. */
  stop() {
    this.stopped = true;
  }
  start() {
    this.stopped = false;
    this.next();
  }

  addFiles(files: readonly File[]) {
    // Finished batches make room, so that the count speaks of what is going on now.
    if (this.isIdle()) this.items = this.items.filter((item) => item.state !== "read");
    const batchId = crypto.randomUUID();
    for (const [i, file] of files.entries()) {
      const item = this.add(file.name, "sending");
      if (i < MAX_FILES) this.files.set(item.key, { file, batchId });
      else
        this.change(item.key, {
          state: "refused",
          message: `Add up to ${MAX_FILES} files at a time.`,
        });
    }
    void this.sendNext();
  }

  /** Puts a document that waits on the server in line, unless it is there already. */
  readDocument(document: Waiting) {
    const known = this.items.find((item) => item.document?.id === document.id);
    if (known && ["waiting", "reading"].includes(known.state)) return;
    if (known) this.change(known.key, { state: "waiting", message: undefined });
    else this.add(document.filename, "waiting", document);
    this.next();
  }

  /** After a reload: what waits on the server goes on, if it can be read without asking anyone. */
  resume(documents: readonly Waiting[]) {
    for (const document of documents)
      if (
        (document.sampleId || this.hooks.serverReadsAll) &&
        !this.items.some((item) => item.document?.id === document.id)
      )
        this.readDocument(document);
  }

  retry(key: string) {
    this.tries.delete(key);
    const item = this.items.find((one) => one.key === key);
    if (item?.document) this.change(key, { state: "waiting", message: undefined });
    else if (this.files.has(key)) this.change(key, { state: "sending", message: undefined });
    void this.sendNext();
    this.next();
  }

  dismiss(key: string) {
    this.files.delete(key);
    this.items = this.items.filter((item) => item.key !== key);
    this.tell();
  }

  /** What was refused for want of a key gets its turn. */
  keyAdded() {
    for (const item of this.items) if (item.state === "needs_key") this.retry(item.key);
  }

  private isIdle = () =>
    !this.items.some((item) => ["sending", "waiting", "reading"].includes(item.state));

  private add(filename: string, state: ItemState, document: Waiting | null = null): QueueItem {
    const item: QueueItem = { key: `q${++this.count}`, filename, state, document };
    this.items = [...this.items, item];
    this.tell();
    return item;
  }

  private change(key: string, more: Partial<QueueItem>) {
    this.items = this.items.map((item) => (item.key === key ? { ...item, ...more } : item));
    this.tell();
  }

  private tell() {
    this.listeners.forEach((listener) => listener());
  }

  /** One request for each file, one after the other: a copy inside a batch is noticed that way. */
  private async sendNext(): Promise<void> {
    if (this.sending) return;
    this.sending = true;
    try {
      for (;;) {
        const item = this.items.find((one) => one.state === "sending" && this.files.has(one.key));
        if (!item) return;
        await this.send(item.key, this.files.get(item.key)!);
      }
    } finally {
      this.sending = false;
    }
  }

  private async send(key: string, sent: { file: File; batchId: string }) {
    const file = await shrinkPhoto(sent.file, MAX_FILE_BYTES);
    if (file.size > MAX_FILE_BYTES)
      return this.refuse(key, `This file is over ${MAX_FILE_SIZE}. Make it smaller and try again.`);
    const form = new FormData();
    form.append("batchId", sent.batchId);
    form.append("files", file, sent.file.name);
    let result: UploadResult;
    try {
      const response = await fetch("/api/uploads", {
        method: "POST",
        body: form,
        // Says only that there is a key, never which.
        headers: this.hooks.ownReader() ? { "X-Countwren-Byok": "1" } : {},
      });
      const body = (await response.json()) as {
        documents?: UploadResult[];
        error?: { message: string };
      };
      if (!body.documents?.[0]) return this.refuse(key, body.error?.message ?? OFFLINE);
      result = body.documents[0];
    } catch {
      return this.change(key, { state: "failed", message: OFFLINE });
    }
    if (result.status === "rejected_file") {
      if (result.reason === "not_a_sample")
        return this.change(key, { state: "needs_key", message: result.message });
      return this.refuse(key, result.message);
    }
    this.files.delete(key);
    if (result.status === "duplicate")
      return this.change(key, {
        state: "duplicate",
        message: result.message,
        duplicateOf: result.id,
      });
    this.change(key, {
      state: "waiting",
      document: {
        id: result.id,
        filename: result.filename,
        mime: result.mime,
        sampleId: result.sampleId ?? null,
      },
    });
    this.next();
  }

  private refuse(key: string, message: string) {
    this.files.delete(key);
    this.change(key, { state: "refused", message });
  }

  private next() {
    if (this.stopped) return;
    while (this.items.filter((item) => item.state === "reading").length < AT_ONCE) {
      const item = this.items.find((one) => one.state === "waiting");
      if (!item?.document) return;
      this.change(item.key, { state: "reading", startedAt: Date.now() });
      void this.read(item.key, item.document);
    }
  }

  private async read(key: string, document: Waiting) {
    const outcome = await this.readOnce(document);
    const tried = (this.tries.get(key) ?? 0) + 1;
    this.tries.set(key, tried);
    if (!outcome.ok && outcome.retryAfter && tried < 3) {
      // Busy: its place goes to another one, and it comes back later.
      this.change(key, { state: "failed", message: outcome.message });
      setTimeout(() => {
        if (this.items.find((item) => item.key === key)?.state !== "failed") return;
        this.change(key, { state: "waiting", message: undefined });
        this.next();
      }, outcome.retryAfter * 1000);
    } else if (outcome.ok)
      this.change(key, {
        state: "read",
        errors: outcome.flags.filter((flag) => flag.severity === "error").length,
        needsLook: outcome.flags.length > 0,
      });
    else if (outcome.code === "bad_key" || outcome.code === "needs_key")
      this.change(key, { state: "needs_key", message: NO_KEY });
    // Somebody else, or another tab, has read it already.
    else if (outcome.code === "wrong_status") this.dismiss(key);
    else this.change(key, { state: "failed", message: outcome.message });

    if (!outcome.ok && outcome.code === "bad_key") this.hooks.onKeyRefused();
    const item = this.items.find((one) => one.key === key);
    if (item) this.hooks.onSettled(item);
    this.next();
  }

  private async readOnce(document: Waiting): Promise<Outcome> {
    if (document.sampleId || (this.hooks.serverReadsAll && !this.hooks.ownReader()))
      return post(`/api/documents/${document.id}/extract`);
    const reader = this.hooks.ownReader();
    if (!reader) return { ok: false, code: "needs_key", message: NO_KEY };
    try {
      const answer = await reader.extractDocument({
        document: { ...document, sha256: "", pageCount: 1 },
        today: "",
        loadFile: async () => {
          const file = await fetch(`/api/documents/${document.id}/file?variant=model-input`);
          if (!file.ok) throw new Error("no file");
          return new Uint8Array(await file.arrayBuffer());
        },
      });
      const { model, stopReason, output, usage, attempts, durationMs } = answer;
      return await post(`/api/documents/${document.id}/extraction-result`, {
        model,
        stopReason,
        output,
        usage,
        attempts,
        durationMs,
      });
    } catch (error) {
      const code = (error as { code?: string }).code ?? "unavailable";
      return { ok: false, code, message: WITH_KEY[code] ?? NOT_NOW };
    }
  }
}

async function post(url: string, body?: object): Promise<Outcome> {
  try {
    const response = await fetch(url, {
      method: "POST",
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TOO_LONG_MS),
    });
    const answer = (await response.json()) as {
      flags?: { severity: string }[];
      error?: { code: string; message: string };
    };
    if (response.ok) return { ok: true, flags: answer.flags ?? [] };
    const retryAfter = Number(response.headers.get("retry-after")) || undefined;
    return {
      ok: false,
      code: answer.error?.code ?? "failed",
      message: answer.error?.message ?? NOT_NOW,
      ...(retryAfter && { retryAfter }),
    };
  } catch (error) {
    const slow = (error as Error).name === "TimeoutError";
    return {
      ok: false,
      code: slow ? "timeout" : "offline",
      message: slow ? WITH_KEY.timeout! : OFFLINE,
    };
  }
}
