import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { getEnv } from "../env.ts";

export type Window = "15 m" | "1 d";
const LENGTH_MS: Record<Window, number> = { "15 m": 15 * 60_000, "1 d": 24 * 3_600_000 };
const TWO_DAYS_S = 2 * 86_400;

export interface Counters {
  /** Counts one use of a key if fewer than `limit` were counted in the window before it. */
  take(key: string, limit: number, window: Window): Promise<boolean>;
  /** Adds to a running total, which can also go down, and returns it. Kept for two days. */
  add(key: string, amount: number): Promise<number>;
}

/** For development and tests, and for one server on its own. A restart forgets it. */
export function memoryCounters(now: () => number = Date.now): Counters {
  const uses = new Map<string, number[]>();
  const totals = new Map<string, number>();
  return {
    take(key, limit, window) {
      if (uses.size > 10_000)
        for (const [old, times] of uses)
          if (now() - (times.at(-1) ?? 0) > LENGTH_MS["1 d"]) uses.delete(old);
      const recent = (uses.get(key) ?? []).filter((time) => now() - time < LENGTH_MS[window]);
      const allowed = recent.length < limit;
      if (allowed) recent.push(now());
      uses.set(key, recent);
      return Promise.resolve(allowed);
    },
    add(key, amount) {
      const total = (totals.get(key) ?? 0) + amount;
      totals.set(key, total);
      return Promise.resolve(total);
    },
  };
}

/** Shared by every server. */
export function upstashCounters(redis: Redis): Counters {
  const limiters = new Map<string, Ratelimit>();
  return {
    async take(key, limit, window) {
      const name = `${limit} per ${window}`;
      let limiter = limiters.get(name);
      if (!limiter) {
        limiter = new Ratelimit({
          redis,
          prefix: "countwren",
          limiter: Ratelimit.slidingWindow(limit, window),
          timeout: 3000,
        });
        limiters.set(name, limiter);
      }
      const { success, reason } = await limiter.limit(key);
      // When it gets no answer in time, the library says yes. That must not count as a yes here.
      if (reason === "timeout") throw new Error("The counter didn't answer");
      return success;
    },
    async add(key, amount) {
      const [total] = await redis
        .pipeline()
        .incrby(`countwren:${key}`, amount)
        .expire(`countwren:${key}`, TWO_DAYS_S)
        .exec<[number, number]>();
      return total;
    },
  };
}

const memory = memoryCounters();
let shared: Counters | undefined;

export function getCounters(): Counters {
  if (shared) return shared;
  const { UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token } = getEnv();
  shared = url && token ? upstashCounters(new Redis({ url, token })) : memory;
  return shared;
}

/** For limits that only protect the demo: if the shared counter is down, this server counts. */
export async function allow(
  key: string,
  limit: number,
  window: Window,
  counters = getCounters(),
): Promise<boolean> {
  try {
    return await counters.take(key, limit, window);
  } catch {
    console.error("shared counter unavailable, counting on this server");
    return memory.take(key, limit, window);
  }
}

/** For limits that protect money: no answer means no. */
export async function allowStrictly(
  key: string,
  limit: number,
  window: Window,
  counters = getCounters(),
): Promise<boolean> {
  try {
    return await counters.take(key, limit, window);
  } catch {
    console.error("shared counter unavailable, live reading refused");
    return false;
  }
}
