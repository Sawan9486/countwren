import { expect, test } from "@playwright/test";
import checksums from "../scripts/samples/checksums.json" with { type: "json" };
import { openDemo, resetDemo } from "./demo";
import { settled } from "./page-checks";

test.beforeAll(resetDemo);

const EVERYWHERE = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "same-origin",
  "permissions-policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
};
const STATIC = ["/", "/styleguide", "/styleguide/screen", "/no/such/page", "/application"];
const APP = ["/app", "/app/ready", "/app/history", "/app/exports", "/app/no/such/page"];

test("every kind of page and answer sends the security headers", async ({ page }) => {
  const get = async (path: string) => {
    const answer = await page.request.get(path, { maxRedirects: 0 });
    expect(answer.headers(), path).toMatchObject(EVERYWHERE);
    return answer.headers()["content-security-policy"];
  };
  const login = await get("/login");
  await openDemo(page);
  for (const path of STATIC) {
    const policy = await get(path);
    expect(policy, path).toContain("frame-ancestors 'none'");
    expect(policy, path).toContain("connect-src 'self';");
    expect(policy, path).not.toContain("nonce-");
  }
  for (const policy of [login, ...(await Promise.all(APP.map(get)))]) {
    expect(policy).toMatch(/script-src 'self' 'nonce-[^']+'/);
    expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(policy).toContain("connect-src 'self' https://api.anthropic.com;");
    expect(policy).toContain("frame-ancestors 'none'");
  }
  for (const path of [
    "/api/cron/reset-demo",
    "/api/exports",
    checksums.S03.path.replace("public", ""),
    "/landing/screen.webp",
    "/robots.txt",
  ])
    await get(path);
  // The reader's code runs under the policy of the page that starts it.
  expect(await get("/pdf-reader/worker.mjs")).toBeUndefined();
});

test("the static pages work under their policy, and the styleguide stays out of search", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  for (const path of ["/", "/styleguide", "/styleguide/screen"]) {
    await page.goto(path);
    await settled(page);
    const robots = page.locator('meta[name="robots"]');
    if (path === "/") await expect(robots).toHaveCount(0);
    else await expect(robots).toHaveAttribute("content", /noindex/);
  }
  expect(errors).toEqual([]);

  // From there into the app only with a full load, which brings the app's own policy.
  await openDemo(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/styleguide/screen");
  await settled(page);
  const loading = page.waitForResponse((answer) => new URL(answer.url()).pathname === "/app/ready");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /Ready/ }).click();
  expect((await loading).request().isNavigationRequest()).toBe(true);
});
