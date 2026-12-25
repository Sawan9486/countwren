import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

/** CI sets DATABASE_URL. On a developer's machine it can come from this ignored file. */
export default function setup() {
  if (existsSync(".local/test.env")) process.loadEnvFile(".local/test.env");
  if (!process.env.DATABASE_URL) throw new Error("These tests need DATABASE_URL: a test database");
  execFileSync("node", ["scripts/migrate.ts"], {
    env: { ...process.env, ...TEST_ENV },
    stdio: ["ignore", "ignore", "inherit"],
  });
}

export const TEST_ENV = {
  AI_MODE: "fixture",
  ANTHROPIC_API_KEY: "",
  FIXTURE_DELAY_SCALE: "0",
  BETTER_AUTH_SECRET: "test-only-secret-test-only-secret",
  IP_HASH_SALT: "test-only-salt-test-only-salt-test",
  CRON_SECRET: "test-only-cron-test-only-cron-test",
  DEMO_PASSWORD: "open-the-demo",
  NEXT_PUBLIC_APP_URL: "http://localhost:3201",
  NEXT_PUBLIC_ALLOW_BYOK: "true",
  PUBLIC_DEMO: "true",
  STORAGE_DRIVER: "local",
};
