import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parseEnv } from "./env";

const long = "x".repeat(32);
const base = {
  DATABASE_URL: "postgres://u:p@127.0.0.1:5434/db",
  BETTER_AUTH_SECRET: long,
  IP_HASH_SALT: long,
  CRON_SECRET: long,
  DEMO_PASSWORD: "open-the-demo",
  NEXT_PUBLIC_APP_URL: "http://localhost:3200",
};

test("runs with no reading key at all", () => {
  const env = parseEnv(base);
  expect(env.AI_MODE).toBeUndefined();
  expect(env.STORAGE_DRIVER).toBe("local");
  expect(env.ANTHROPIC_MODEL).toBe("claude-opus-5-6");
});

test("names the missing variable", () => {
  expect(() => parseEnv({ ...base, DATABASE_URL: undefined })).toThrow("DATABASE_URL is missing");
  expect(() => parseEnv({ ...base, CRON_SECRET: "" })).toThrow("CRON_SECRET is missing");
});

test("never prints a value", () => {
  expect(() => parseEnv({ ...base, CRON_SECRET: "hunter2" })).toThrow(/^(?![\s\S]*hunter2)/);
});

test("live mode needs a key", () => {
  expect(() => parseEnv({ ...base, AI_MODE: "live" })).toThrow(
    "AI_MODE=live needs ANTHROPIC_API_KEY",
  );
});

test("the online app needs shared counters and a place for files", () => {
  const online = { ...base, VERCEL_ENV: "production" };
  expect(() => parseEnv(online)).toThrow(
    /STORAGE_DRIVER must be database[^]*UPSTASH_REDIS_REST_URL/,
  );
  expect(
    parseEnv({
      ...online,
      STORAGE_DRIVER: "database",
      UPSTASH_REDIS_REST_URL: "https://example.com",
      UPSTASH_REDIS_REST_TOKEN: "x",
    }).STORAGE_DRIVER,
  ).toBe("database");
});

test(".env.example lists every variable", () => {
  const example = readFileSync(".env.example", "utf8");
  const source = readFileSync("src/lib/env.ts", "utf8");
  const names = [...source.matchAll(/^ {4}([A-Z_]+):/gm)].map((match) => match[1]!);
  expect(names.length).toBeGreaterThan(20);
  for (const name of names.filter((name) => name !== "VERCEL_ENV"))
    expect(example).toMatch(new RegExp(`^${name}=`, "m"));
});
