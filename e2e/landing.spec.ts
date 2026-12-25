import { expect, test } from "@playwright/test";
import { resetDemo, watchOutside } from "./demo";
import { checkPage, settled } from "./page-checks";

test.beforeAll(resetDemo);

test("one button leads from the front page into the demo, with the app's content policy", async ({
  page,
}) => {
  const outside = await watchOutside(page);
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.goto("/");
  await settled(page);
  const loading = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/app" && response.status() === 200,
  );
  await page.getByRole("button", { name: "Open the demo workspace" }).first().click();
  const app = await loading;
  expect(app.request().isNavigationRequest()).toBe(true);
  expect(await app.headerValue("content-security-policy")).toContain("script-src 'self' 'nonce-");
  await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /\$63\.00/ })).toBeVisible();

  // Going back and pressing it again keeps the same visit.
  await page.goto("/");
  await page.getByRole("button", { name: "Open the demo workspace" }).last().click();
  await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test("the button works without scripts, and not from another site", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: "Open the demo workspace" }).first().click();
  await expect(page).toHaveURL(/\/app$/);
  await context.close();

  const other = await browser.newContext();
  const answer = await other.request.post("/demo", {
    headers: { "Sec-Fetch-Site": "cross-site" },
    maxRedirects: 0,
  });
  expect(answer.headers().location).toBe("/");
  expect(await other.cookies()).toEqual([]);
  await other.close();
});

test("the front page reads well at every width", async ({ page }) => {
  await checkPage(page, "/");
  // The real screen shows, not a missing picture, and says what is on it.
  const picture = page.getByAltText(/The subtotal is \$63\.00 too high/);
  expect(await picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(
    1000,
  );
  await expect(page.getByText("Not measured yet: needs API credit")).toBeVisible();
  await expect(page.getByText("Demo: fictional data")).toBeVisible();
});

test("public pages have a title, a description, an icon and a picture for sharing", async ({
  page,
  request,
}) => {
  const titles = new Set<string>();
  for (const path of ["/", "/login", "/styleguide"]) {
    await page.goto(path);
    titles.add(await page.title());
    const content = (name: string) =>
      page
        .locator(`meta[name="${name}"], meta[property="${name}"]`)
        .first()
        .getAttribute("content");
    expect((await content("description"))!.length, path).toBeGreaterThan(50);
    expect(await content("og:image:alt"), path).toContain("Countwren");
    const share = new URL((await content("og:image"))!);
    expect((await request.get(share.pathname + share.search)).headers()["content-type"]).toBe(
      "image/png",
    );
    await expect(page.locator('link[rel="icon"]').first()).toBeAttached();
  }
  expect(titles.size).toBe(3);
  await page.goto("/no/such/page");
  await expect(page).toHaveTitle("Page not found | Countwren");
});
