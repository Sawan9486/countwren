import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ReadInput } from "../adapter";
import { createClient } from "../client";
import { billed } from "../pricing";
import { liveAdapter } from "./adapter";

// The real library with the network taken away, so what is checked is what would be sent.
const network = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal("fetch", network);
  network.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const KEY = "test-key-that-is-not-real";
const answer = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "request-id": "req_1", "retry-after-ms": "1" } });
const message = (more: object = {}) => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "claude-opus-5-6",
  stop_reason: "end_turn",
  content: [
    { type: "thinking", thinking: "", signature: "x" },
    { type: "text", text: '{"total":' },
    { type: "text", text: '"1.00"}' },
  ],
  usage: { input_tokens: 2500, output_tokens: 2400, cache_read_input_tokens: 2500 },
  ...more,
});
const input: ReadInput = {
  document: { id: "1", sha256: "", filename: "a.pdf", mime: "application/pdf", pageCount: 1 },
  today: "2026-11-24",
  loadFile: () => Promise.resolve(new Uint8Array([1, 2, 3])),
};
const read = (more: Partial<ReadInput> = {}) =>
  liveAdapter(createClient(KEY), "claude-opus-5-6").extractDocument({ ...input, ...more });

test("one request with the fallback on, and only the key it was given", async () => {
  vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "from-the-machine");
  vi.stubEnv("ANTHROPIC_BASE_URL", "http://somewhere.example");
  network.mockResolvedValue(answer(message()));
  const response = await read();
  expect(network).toHaveBeenCalledTimes(1);
  const [url, init] = network.mock.calls[0]!;
  expect(new URL(url as string).host).toBe("api.anthropic.com");
  const headers = new Headers(init!.headers);
  expect(headers.get("authorization")).toBe(`Bearer ${KEY}`);
  expect(headers.get("anthropic-beta")).toBe("server-side-fallback-2026-07-01");
  const body = JSON.parse(init!.body as string) as Record<string, unknown>;
  expect(Object.keys(body).toSorted()).toEqual([
    "fallbacks",
    "max_tokens",
    "messages",
    "model",
    "output_config",
    "system",
    "thinking",
  ]);
  expect(body.fallbacks).toBe("default");
  expect(response).toMatchObject({
    model: "claude-opus-5-6",
    stopReason: "end_turn",
    output: '{"total":"1.00"}',
    usage: { input_tokens: 2500, cache_creation_input_tokens: 0 },
  });
  expect(billed(response.attempts)).toBe("0.05850");
});

test("a photo is sent as the JPEG copy, whatever it was uploaded as", async () => {
  network.mockResolvedValue(answer(message()));
  await read({ document: { ...input.document, mime: "image/png" } });
  expect(network.mock.calls[0]![1]!.body).toContain('"media_type":"image/jpeg"');
});

test("when another model takes over, both attempts are paid at their own price", async () => {
  const usage = { input_tokens: 1_000_000, output_tokens: 0 };
  network.mockResolvedValue(
    answer(
      message({
        model: "claude-opus-5",
        usage: {
          ...usage,
          iterations: [
            { type: "message", model: "claude-opus-5-6", ...usage },
            { type: "fallback_message", model: "claude-opus-5", ...usage },
          ],
        },
      }),
    ),
  );
  const response = await read();
  expect(response.model).toBe("claude-opus-5");
  expect(billed(response.attempts)).toBe("9.00000");
  expect(billed([{ model: "a-new-model", usage: response.usage }])).toBe("5.00000");
});

describe("errors keep a code and never the message, which can repeat the key", () => {
  test.each([
    [400, "bad_request", 1],
    [401, "bad_key", 1],
    [403, "bad_key", 1],
    [404, "bad_model", 1],
    [429, "busy", 2],
    [500, "unavailable", 2],
    [529, "unavailable", 2],
  ])("%i is %s", async (status, code, calls) => {
    network.mockImplementation(() =>
      Promise.resolve(
        answer({ type: "error", error: { type: "x", message: `bad key ${KEY}` } }, status),
      ),
    );
    const error = await read().catch((caught: unknown) => caught);
    expect(error).toMatchObject({ name: "ReadError", code, requestId: "req_1" });
    expect(`${String(error)} ${JSON.stringify(error)} ${(error as Error).stack}`).not.toContain(
      KEY,
    );
    expect((error as Error).cause).toBeUndefined();
    expect(network).toHaveBeenCalledTimes(calls);
  });

  test("no connection, and no answer in time", async () => {
    network.mockRejectedValue(new TypeError("fetch failed"));
    await expect(read()).rejects.toMatchObject({ code: "offline" });
    network.mockRejectedValue(new DOMException("aborted", "AbortError"));
    await expect(read()).rejects.toMatchObject({ code: "timeout" });
  });
});

test("nothing is logged, even when the environment asks for everything", async () => {
  vi.stubEnv("ANTHROPIC_LOG", "debug");
  const logs = (["debug", "log", "info", "warn", "error"] as const).map((name) =>
    vi.spyOn(console, name).mockImplementation(() => {}),
  );
  network.mockResolvedValue(answer(message()));
  await read();
  expect(logs.flatMap((log) => log.mock.calls)).toEqual([]);
  logs.forEach((log) => log.mockRestore());
});
