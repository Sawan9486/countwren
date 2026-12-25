import { beforeEach, expect, test, vi } from "vitest";
import { getEnv } from "../env";
import { memoryCounters, type Counters } from "./ratelimit";

vi.mock("../env", () => {
  const env = { DAILY_SPEND_CAP_USD: 1 };
  return { getEnv: () => env };
});
const { LIMITS, allowDemoSignIn, allowSignIn, allowUpload, refuseRead, reserveSpend } =
  await import("./rules");

const times = async (count: number, run: () => Promise<unknown>) => {
  for (let i = 0; i < count; i++) await run();
};
beforeEach(() => {
  getEnv().DAILY_SPEND_CAP_USD = 1;
});

test("sign-in: 10 tries, or 60 for the open demo, and one doesn't use up the other", async () => {
  await times(10, async () => expect(await allowSignIn("a")).toBe(true));
  expect(await allowSignIn("a")).toBe(false);
  await times(60, async () => expect(await allowDemoSignIn("a")).toBe(true));
  expect(await allowDemoSignIn("a")).toBe(false);
  expect(await allowSignIn("b")).toBe(true);
});

test("40 stored files a day", async () => {
  await times(LIMITS.uploads, async () => expect(await allowUpload("a")).toBe(true));
  expect(await allowUpload("a")).toBe(false);
});

test("60 demo reads a day, shared with results from a visitor's own key", async () => {
  await times(30, async () => expect(await refuseRead("fixture", "a")).toBeNull());
  await times(30, async () => expect(await refuseRead("byok", "a")).toBeNull());
  expect(await refuseRead("fixture", "a")).toBe("rate_limited");
});

test("8 live reads a day each, and 60 for everybody", async () => {
  await times(8, async () => expect(await refuseRead("live", "v0")).toBeNull());
  expect(await refuseRead("live", "v0")).toBe("rate_limited");
  for (let i = 8; i < 60; i++) expect(await refuseRead("live", `v${i}`)).toBeNull();
  expect(await refuseRead("live", "one-more")).toBe("spend_cap");
});

test("the day's money is used up by what reads cost, and is new each day", async () => {
  const counters = memoryCounters();
  const day = new Date("2026-11-24T10:00:00Z");
  const next = new Date("2026-11-25T00:00:01Z");
  let reads = 0;
  for (let i = 0; i < 100; i++) {
    const reservation = await reserveSpend(counters, day);
    if (!reservation) break;
    await reservation.settle("0.05850");
    reads++;
  }
  // 16 x 0.0585 is 0.936, which leaves too little for another.
  expect(reads).toBe(16);
  expect(await reserveSpend(counters, next)).not.toBeNull();
});

test("reads that start together can't all pass on the same money", async () => {
  const counters = memoryCounters();
  const all = await Promise.all(Array.from({ length: 50 }, () => reserveSpend(counters)));
  expect(all.filter(Boolean)).toHaveLength(10);
});

test("no money or no counter means no live reads", async () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  getEnv().DAILY_SPEND_CAP_USD = 0;
  expect(await reserveSpend(memoryCounters())).toBeNull();
  getEnv().DAILY_SPEND_CAP_USD = 1;
  const down: Counters = { ...memoryCounters(), add: () => Promise.reject(new Error("down")) };
  expect(await reserveSpend(down)).toBeNull();
  quiet.mockRestore();
});
