import { expect, test, vi } from "vitest";
import checksums from "../../../../scripts/samples/checksums.json";
import type { ReadInput } from "../adapter";
import { fixtureAdapter } from "./adapter";

const input = (sha256: string): ReadInput => ({
  document: { id: "1", sha256, filename: "a.pdf", mime: "application/pdf", pageCount: 1 },
  today: "2026-11-24",
  loadFile: () => Promise.reject(new Error("a sample's file is never opened")),
});

test("a sample is found by its hash alone, without the network", async () => {
  const network = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no network"));
  const adapter = fixtureAdapter(0);
  const response = await adapter.extractDocument(input(checksums.S03.sha256));
  expect(response).toMatchObject({ fixtureId: "S03", stopReason: "end_turn", durationMs: 9400 });
  expect(network).not.toHaveBeenCalled();
  network.mockRestore();
});

test("any other file needs a key", async () => {
  const adapter = fixtureAdapter(0);
  const other = input("0".repeat(64));
  expect(adapter.canRead(other)).toBe(false);
  await expect(adapter.extractDocument(other)).rejects.toMatchObject({ code: "needs_key" });
});

test("the wait follows the scale", async () => {
  const started = performance.now();
  await fixtureAdapter(0.01).extractDocument(input(checksums.S03.sha256));
  expect(performance.now() - started).toBeGreaterThan(90);
});
