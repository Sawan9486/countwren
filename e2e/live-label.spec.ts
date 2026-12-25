import { spawn, type ChildProcess } from "node:child_process";
import { expect, test } from "@playwright/test";
import { serverEnv } from "../playwright.config";
import { openDemo, resetDemo } from "./demo";

const PORT = 3202;
let server: ChildProcess;

test.use({ baseURL: `http://localhost:${PORT}` });

// A second server in live mode. Its key is made up, and nothing here asks for a reading.
test.beforeAll(async ({ request }) => {
  resetDemo();
  server = spawn("node_modules/.bin/next", ["start", "-H", "127.0.0.1", "-p", String(PORT)], {
    env: {
      ...process.env,
      ...serverEnv,
      AI_MODE: "live",
      ANTHROPIC_API_KEY: "test-only-not-a-real-key",
      NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`,
    } as NodeJS.ProcessEnv,
    stdio: "ignore",
  });
  await expect
    .poll(
      () =>
        request.get("/login").then(
          (answer) => answer.status(),
          () => 0,
        ),
      {
        timeout: 25_000,
      },
    )
    .toBe(200);
});
test.afterAll(() => void server.kill());

test("in live mode there is no demo label and no word about samples only", async ({ page }) => {
  await openDemo(page);
  await expect(page.getByText(/^8 to check/)).toBeVisible();
  await expect(page.getByText(/Demo mode|Using your key/)).toHaveCount(0);
});
