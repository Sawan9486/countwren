import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { buildRequest } from "../request";
import { requestTemplate } from "../request";
import type { ReadInput } from "../adapter";

const KEY = "test-key-that-is-not-real";
const network = vi.fn<typeof fetch>();
const storage = { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn() };
const setCookie = vi.fn();
let leave: () => void;

beforeEach(() => {
  vi.resetModules();
  network.mockReset();
  vi.stubGlobal("fetch", network);
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("sessionStorage", storage);
  vi.stubGlobal("indexedDB", { open: storage.setItem });
  vi.stubGlobal("document", {
    set cookie(value: string) {
      setCookie(value);
    },
  });
  // Enough of a browser for the library to notice that it is in one.
  vi.stubGlobal("navigator", { userAgent: "test" });
  vi.stubGlobal("window", {
    document: {},
    addEventListener: (_: string, listener: () => void) => (leave = listener),
  });
  network.mockImplementation((url) =>
    Promise.resolve(
      String(url).startsWith("/api")
        ? Response.json({ today: "2026-12-25", template: requestTemplate("claude-opus-5-6") })
        : Response.json({
            id: "msg_1",
            type: "message",
            role: "assistant",
            model: "claude-opus-5-6",
            stop_reason: "end_turn",
            content: [{ type: "text", text: "{}" }],
            usage: { input_tokens: 10, output_tokens: 5 },
          }),
    ),
  );
});
afterEach(() => vi.unstubAllGlobals());

const input: ReadInput = {
  document: { id: "1", sha256: "", filename: "my bill.pdf", mime: "application/pdf", pageCount: 1 },
  today: "",
  loadFile: () => Promise.resolve(new Uint8Array([1, 2, 3])),
};

test("sends the same request as the server would, with the key to the AI service only", async () => {
  const { byokAdapter } = await import("./adapter");
  const response = await byokAdapter(KEY).extractDocument(input);
  expect(response).toMatchObject({ output: "{}", stopReason: "end_turn", fixtureId: null });
  expect(network).toHaveBeenCalledTimes(2);
  const [ours, theirs] = network.mock.calls;
  expect(JSON.stringify(ours)).not.toContain(KEY);
  expect(new URL(theirs![0] as string).host).toBe("api.anthropic.com");
  const { fallbacks, ...body } = JSON.parse(theirs![1]!.body as string) as Record<string, unknown>;
  expect(fallbacks).toBe("default");
  expect(body).toEqual(
    buildRequest({
      model: "claude-opus-5-6",
      filename: "my bill.pdf",
      today: "2026-12-25",
      file: { mime: "application/pdf", base64: "AQID" },
    }),
  );
  expect(theirs![1]!.body).not.toContain(KEY);
});

test("the key is never stored or logged, can't be read back, and goes when the page is left", async () => {
  const logs = (["debug", "log", "info", "warn", "error"] as const).map((name) =>
    vi.spyOn(console, name).mockImplementation(() => {}),
  );
  const { ownKey } = await import("./session");
  const heard = vi.fn();
  ownKey.subscribe(heard);
  ownKey.use(KEY);
  await ownKey.reader()!.extractDocument(input);
  expect(JSON.stringify([ownKey, ownKey.reader()])).not.toContain(KEY);
  expect(String(Object.values(ownKey.reader()!).map(String))).not.toContain(KEY);
  for (const call of [...Object.values(storage), setCookie]) expect(call).not.toHaveBeenCalled();
  expect(logs.flatMap((log) => log.mock.calls)).toEqual([]);
  logs.forEach((log) => log.mockRestore());

  expect(ownKey.isHeld()).toBe(true);
  leave();
  expect(ownKey.isHeld()).toBe(false);
  expect(heard).toHaveBeenCalledTimes(2);
});

test("a refused key gives our own code and never the key", async () => {
  network.mockImplementation((url) =>
    Promise.resolve(
      String(url).startsWith("/api")
        ? Response.json({ today: "2026-12-25", template: requestTemplate("claude-opus-5-6") })
        : Response.json({ error: { message: `invalid ${KEY}` } }, { status: 401 }),
    ),
  );
  const { byokAdapter } = await import("./adapter");
  const error = await byokAdapter(KEY)
    .extractDocument(input)
    .catch((caught: unknown) => caught);
  expect(error).toMatchObject({ name: "ReadError", code: "bad_key" });
  expect(`${String(error)} ${JSON.stringify(error)} ${(error as Error).stack}`).not.toContain(KEY);
});
