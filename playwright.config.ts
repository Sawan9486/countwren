import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const PORT = 3201;

// A database of its own, emptied into its first state before every run. CI sets DATABASE_URL;
// on a developer's machine it can come from this ignored file.
if (existsSync(".local/e2e.env")) process.loadEnvFile(".local/e2e.env");
if (!process.env.DATABASE_URL) throw new Error("e2e needs DATABASE_URL: an empty test database");

/** The test server's settings, for the script that puts the database back between tests too. */
export const serverEnv = {
  AI_MODE: "fixture",
  FIXTURE_DELAY_SCALE: "0",
  DATABASE_URL: process.env.DATABASE_URL,
  BETTER_AUTH_SECRET: "test-only-secret-test-only-secret",
  IP_HASH_SALT: "test-only-salt-test-only-salt-test",
  CRON_SECRET: "test-only-cron-test-only-cron-test",
  DEMO_PASSWORD: "open-the-demo",
  OWNER_PASSWORD: "test-only-owner",
  NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`,
  NEXT_PUBLIC_ALLOW_BYOK: "true",
  PUBLIC_DEMO: "true",
  STORAGE_DRIVER: "local",
  LOCAL_STORAGE_DIR: ".local/e2e-uploads",
};

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, browserName: "chromium" },
  webServer: {
    command: `node scripts/migrate.ts && node scripts/seed.ts && pnpm exec next start -H 127.0.0.1 -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    env: serverEnv,
  },
});
