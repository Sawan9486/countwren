import { expect, test } from "vitest";
import { parseEnv } from "@/lib/env";
import { directUrl, onlineEnv, problemWith } from "../scripts/online-env.ts";

const answers = {
  appUrl: "https://countwren.example.com",
  databaseUrl: ["postgresql://u:p", "ep-one-pooler.example.com/db?sslmode=require"].join("@"),
  redisUrl: "https://redis.example.com",
  redisToken: "test-only-test-only-test-only",
};

test("the settings it writes are enough for the online app, and no reading key is among them", () => {
  const settings = onlineEnv(answers);
  expect(parseEnv({ ...settings, VERCEL_ENV: "production" })).toMatchObject({
    AI_MODE: "fixture",
    STORAGE_DRIVER: "database",
    PUBLIC_DEMO: true,
    UPLOAD_TTL_HOURS: 24,
  });
  expect(Object.keys(settings).join()).not.toMatch(/API_KEY|OWNER/);
});

test("running it again keeps the secrets it made", () => {
  const first = onlineEnv(answers);
  expect(onlineEnv(answers, first)).toEqual(first);
  expect(onlineEnv(answers).CRON_SECRET).not.toBe(first.CRON_SECRET);
});

test("wrong answers get a sentence that doesn't repeat them", () => {
  for (const key of ["appUrl", "databaseUrl", "redisUrl", "redisToken"] as const) {
    expect(problemWith(key, answers[key])).toBeNull();
    const problem = problemWith(key, "hunter2");
    expect(problem).not.toBeNull();
    expect(problem).not.toContain("hunter2");
  }
  expect(problemWith("appUrl", "https://countwren.example.com/")).not.toBeNull();
});

test("tables are made over the direct address", () => {
  expect(directUrl(answers.databaseUrl)).toContain("@ep-one.example.com/");
});
