import { Decimal } from "decimal.js";
import type { AiMode } from "../ai/mode.ts";
import { getEnv } from "../env.ts";
import { allow, allowStrictly, getCounters } from "./ratelimit.ts";

export const LIMITS = { liveReads: 8, reads: 60, allLiveReads: 60, uploads: 40, exports: 60 };

export const allowSignIn = (visitor: string) => allow(`login:${visitor}`, 10, "15 m");
/** Nothing to guess here, and one office can share an address, so the limit is wider. */
export const allowDemoSignIn = (visitor: string) => allow(`demo:${visitor}`, 60, "15 m");
/** Counts files that will be stored. Samples are not. */
export const allowUpload = (visitor: string) => allow(`rl:up:${visitor}`, LIMITS.uploads, "1 d");

export const allowExport = (visitor: string) => allow(`rl:exp:${visitor}`, LIMITS.exports, "1 d");

export type ReadRefusal = "rate_limited" | "spend_cap";

/** Null when the visitor may have one more document read. */
export async function refuseRead(mode: AiMode, visitor: string): Promise<ReadRefusal | null> {
  if (mode !== "live")
    return (await allow(`rl:read:${visitor}`, LIMITS.reads, "1 d")) ? null : "rate_limited";
  if (!(await allowStrictly(`rl:ext:${visitor}`, LIMITS.liveReads, "1 d"))) return "rate_limited";
  return (await allowStrictly("rl:ext:global", LIMITS.allLiveReads, "1 d")) ? null : "spend_cap";
}

/** Set aside before a live read, in USD: about twice a usual one, so a few at once stay near the cap. */
const RESERVE = new Decimal("0.10");
/** Whole numbers can be added in one step, so two servers can't overwrite each other's total. */
const units = (usd: Decimal.Value) =>
  new Decimal(usd).times(100_000).toDecimalPlaces(0, Decimal.ROUND_UP).toNumber();

export interface Reservation {
  /** Replaces the amount set aside with what the read really cost. */
  settle(usd: string): Promise<void>;
}

/** Takes a read's cost out of today's limit before it starts. Null when there isn't enough left. */
export async function reserveSpend(
  counters = getCounters(),
  now = new Date(),
): Promise<Reservation | null> {
  const key = `spend:${now.toISOString().slice(0, 10)}`;
  const reserved = units(RESERVE);
  let total: number;
  try {
    total = await counters.add(key, reserved);
    if (total > units(getEnv().DAILY_SPEND_CAP_USD)) {
      await counters.add(key, -reserved);
      return null;
    }
  } catch {
    console.error("spend counter unavailable, live reading refused");
    return null;
  }
  return {
    async settle(usd) {
      try {
        await counters.add(key, units(usd) - reserved);
      } catch {
        // The amount set aside stays counted, which errs on the safe side.
        console.error("spend counter not updated");
      }
    },
  };
}
