import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";
import { Client } from "pg";
import { serverEnv } from "../playwright.config";

/** Puts the demo workspace into its first state. Uploads of earlier tests are gone afterwards. */
export function resetDemo() {
  execFileSync("node", ["scripts/seed.ts", "--reset-only"], {
    env: { ...process.env, ...serverEnv } as NodeJS.ProcessEnv,
  });
}

export async function openDemo(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Open the demo workspace" }).click();
  await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
}

/** Opens a waiting document from the list by what its card says. */
export async function openCard(page: Page, text: RegExp) {
  const card = page.getByRole("region", { name: "Inbox" }).getByRole("link", { name: text });
  const href = await card.getAttribute("href");
  await card.click();
  await page.waitForURL(`**${href}`);
}

/** Every request that leaves the app. The AI service is never reached for real: a test that needs it answers itself. */
export async function watchOutside(page: Page): Promise<string[]> {
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!["localhost", "127.0.0.1"].includes(url.hostname) && url.protocol.startsWith("http"))
      outside.push(request.url());
  });
  await page.route("https://**", (route) => route.abort());
  return outside;
}

/** As if nobody had used the demo for this long. */
export async function quietFor(minutes: number) {
  const db = new Client({ connectionString: serverEnv.DATABASE_URL });
  await db.connect();
  await db.query("update users set updated_at = now() - make_interval(mins => $1)", [minutes]);
  await db.end();
}
