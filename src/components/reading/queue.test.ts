import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ExtractionAdapter } from "@/lib/ai/adapter";
import { ReadError } from "@/lib/ai/errors";
import { ReadingQueue } from "./queue";

const network = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const onKeyRefused = vi.fn();
const onSettled = vi.fn();
let reader: ExtractionAdapter | null;

beforeEach(() => {
  vi.stubGlobal("fetch", network);
  for (const mock of [network, onKeyRefused, onSettled]) mock.mockReset();
  reader = null;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const start = (serverReadsAll = false) =>
  new ReadingQueue({ serverReadsAll, ownReader: () => reader, onKeyRefused, onSettled });
const sample = (n: number) => ({
  id: `d${n}`,
  filename: `${n}.pdf`,
  mime: "application/pdf",
  sampleId: `S0${n}`,
});
const states = (queue: ReadingQueue) => queue.getItems().map((item) => item.state);
const file = (name: string) => new File(["x"], name, { type: "application/pdf" });
const answer = (body: object, status = 200, headers = {}) =>
  Promise.resolve(Response.json(body, { status, headers }));
const refusedFile = {
  documents: [{ filename: "a", status: "rejected_file", reason: "not_a_sample", message: "No" }],
};
const storedFile = (id: string) => ({
  documents: [{ id, ref: "D-1", filename: "a", mime: "application/pdf", status: "uploaded" }],
});
const readBy = (extractDocument: ExtractionAdapter["extractDocument"]): ExtractionAdapter => ({
  mode: "byok",
  canRead: () => true,
  extractDocument,
});

test("reads three at a time, and the next as soon as one is done", async () => {
  const finish: (() => void)[] = [];
  network.mockImplementation(
    () => new Promise((resolve) => finish.push(() => resolve(Response.json({ flags: [] })))),
  );
  const queue = start();
  for (let n = 1; n <= 5; n++) queue.readDocument(sample(n));
  expect(states(queue)).toEqual(["reading", "reading", "reading", "waiting", "waiting"]);
  finish[0]!();
  await vi.waitFor(() => expect(states(queue)[3]).toBe("reading"));
  expect(states(queue)).toEqual(["read", "reading", "reading", "reading", "waiting"]);
  // Asking again for one that is on its way changes nothing.
  queue.readDocument(sample(5));
  expect(queue.getItems()).toHaveLength(5);
});

test("after it is stopped nothing new starts, and it goes on when started again", () => {
  network.mockImplementation(() => new Promise(() => {}));
  const queue = start();
  queue.stop();
  queue.readDocument(sample(1));
  expect(states(queue)).toEqual(["waiting"]);
  queue.start();
  expect(states(queue)).toEqual(["reading"]);
});

test("after a reload only what the server can read by itself goes on", () => {
  network.mockImplementation(() => new Promise(() => {}));
  const own = { ...sample(2), sampleId: null };
  // A key can cost its owner money, so files of an earlier visit wait for a click.
  reader = readBy(() => new Promise(() => {}));
  const queue = start();
  queue.resume([sample(1), own]);
  expect(queue.getItems().map((item) => item.document!.id)).toEqual(["d1"]);
});

test("a file that isn't a sample waits for a key, and is added once there is one", async () => {
  network.mockImplementation((url) => answer(url === "/api/uploads" ? refusedFile : {}));
  const queue = start();
  queue.addFiles([file("mine.pdf")]);
  await vi.waitFor(() => expect(states(queue)).toEqual(["needs_key"]));
  expect(network.mock.calls[0]![1]!.headers).toEqual({});

  const extract = vi.fn().mockResolvedValue({ output: "{}", attempts: [] });
  reader = readBy(extract);
  network.mockImplementation((url) =>
    answer(url === "/api/uploads" ? storedFile("d9") : { flags: [{ severity: "error" }] }),
  );
  queue.keyAdded();
  await vi.waitFor(() => expect(states(queue)).toEqual(["read"]));
  expect(network.mock.calls[1]![1]!.headers).toEqual({ "X-Countwren-Byok": "1" });
  expect(extract).toHaveBeenCalledTimes(1);
  expect(network.mock.calls.at(-1)![0]).toBe("/api/documents/d9/extraction-result");
  expect(queue.getItems()[0]).toMatchObject({ errors: 1, needsLook: true });
});

test("a key that isn't accepted stops at the first document, and nothing is sent to the server", async () => {
  network.mockImplementation(() => answer(storedFile("d9")));
  reader = readBy(() => Promise.reject(new ReadError("bad_key")));
  const queue = start();
  queue.addFiles([file("mine.pdf")]);
  await vi.waitFor(() => expect(states(queue)).toEqual(["needs_key"]));
  expect(onKeyRefused).toHaveBeenCalledTimes(1);
  expect(network.mock.calls.map(([url]) => url)).toEqual(["/api/uploads"]);
});

test("a busy service is asked again after the time it names, twice at most", async () => {
  vi.useFakeTimers();
  network.mockImplementation(() =>
    answer({ error: { code: "busy", message: "Later" } }, 503, { "Retry-After": "20" }),
  );
  const queue = start();
  queue.readDocument(sample(1));
  await vi.advanceTimersByTimeAsync(100);
  expect(queue.getItems()[0]).toMatchObject({ state: "failed", message: "Later" });
  await vi.advanceTimersByTimeAsync(120_000);
  expect(network).toHaveBeenCalledTimes(3);
});

test("too many files, too large ones and a lost connection each say why", async () => {
  network.mockRejectedValue(new TypeError("fetch failed"));
  const queue = start();
  const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], "big.pdf", {
    type: "application/pdf",
  });
  queue.addFiles([big, ...Array.from({ length: 20 }, (_, i) => file(`${i}.pdf`))]);
  await vi.waitFor(() => expect(states(queue)).not.toContain("sending"));
  const items = queue.getItems();
  expect(items[0]).toMatchObject({
    state: "refused",
    message: "This file is over 4 MB. Make it smaller and try again.",
  });
  expect(items[1]).toMatchObject({ state: "failed" });
  expect(items[1]!.message).toContain("connection was lost");
  expect(items[20]).toMatchObject({
    state: "refused",
    message: "Add up to 20 files at a time.",
  });
});
