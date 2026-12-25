import { expect, test, type Page } from "@playwright/test";
import { openDemo, resetDemo } from "./demo";
import { checkPage, WIDTHS } from "./page-checks";

test.beforeAll(resetDemo);

test("nothing under /app opens without signing in", async ({ page, request }) => {
  for (const path of ["/app", "/app/history", "/app/documents/x"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    const answer = await request.get(path, { maxRedirects: 0 });
    expect(answer.status()).toBe(307);
    expect(await answer.text()).not.toContain("D-00");
  }
});

test("a wrong password is refused and the email stays", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("ruth@example.com");
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("That email and password don't match.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("ruth@example.com");
  expect(await page.context().cookies()).toEqual([]);
});

test("the shown demo account signs in, and signing out closes the app", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("demo@example.com");
  await page.getByLabel("Password").fill("open-the-demo");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
  const [cookie] = await page.context().cookies();
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.context().addCookies([cookie!]);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login$/);
});

test("the owner signs in with their own password", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("ruth@example.com");
  await page.getByLabel("Password").fill("test-only-owner");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
});

test("password guessing stops after ten tries, and has no side door", async ({ browser }) => {
  const context = await browser.newContext({
    extraHTTPHeaders: { "x-forwarded-for": "203.0.113.9" },
  });
  const page = await context.newPage();
  await page.goto("/login");
  for (let i = 0; i < 11; i++) {
    await page.getByLabel("Email").fill("ruth@example.com");
    await page.getByLabel("Password").fill(`guess-${i}`);
    const answer = page.waitForResponse((response) => response.request().method() === "POST");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await answer;
  }
  await expect(page.getByText("Too many tries.")).toBeVisible();
  // Now even the right password has to wait.
  await page.getByLabel("Password").fill("test-only-owner");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Too many tries.")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  const direct = await context.request.post("/api/auth/sign-in/email", {
    data: { email: "ruth@example.com", password: "guess" },
  });
  expect(direct.status()).toBe(404);
  await context.close();
});

test("the inbox shows what waits, problems first, with names in full", async ({ page }) => {
  await openDemo(page);
  await expect(page.getByText("8 to check, 5 need you")).toBeVisible();
  const cards = page
    .getByRole("region", { name: "Inbox" })
    .getByRole("listitem")
    .filter({ has: page.getByRole("link") });
  await expect(cards).toHaveCount(8);
  for (const i of [0, 1, 2])
    await expect(cards.nth(i)).toContainText(/Doesn't add up|Seen before|Check the date/);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    const cut = await cards.evaluateAll((items) =>
      items.flatMap((item) =>
        [...item.querySelectorAll<HTMLElement>("span")]
          .filter((span) => span.scrollWidth > span.clientWidth + 1 && span.clientWidth > 0)
          .filter((span) => getComputedStyle(span).overflow === "hidden")
          .map((span) => span.innerText),
      ),
    );
    expect(cut, `${width} px`).toEqual([]);
  }
});

test("the sign-in page and the app read well at every width", async ({ page }) => {
  test.setTimeout(120_000);
  await checkPage(page, "/login");
  await openDemo(page);
  for (const path of ["/app", "/no/such/page"]) await checkPage(page, path);
});

test.describe("a tap before the page is ready", () => {
  /** Holds the page's code back until `release` is called, as on a slow phone. */
  async function holdScripts(page: Page) {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/_next/static/**/*.js", async (route) => {
      await held;
      await route.continue();
    });
    return release;
  }

  test("opens the tab it was meant for", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const release = await holdScripts(page);
    await page.goto("/styleguide/screen", { waitUntil: "commit" });
    await page.getByRole("tab", { name: "Document" }).click();
    await expect(page.getByAltText(/S03-/)).toBeHidden();
    release();
    await expect(page.getByAltText(/S03-/)).toBeVisible();
    await expect(page.getByRole("tab", { name: "Document" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  test("opens the demo mode note once, though it was tapped twice", async ({ page }) => {
    await openDemo(page);
    const release = await holdScripts(page);
    await page.goto("/app", { waitUntil: "commit" });
    const tag = page.getByRole("button", { name: "Demo mode: sample results" });
    await tag.click();
    await tag.click();
    release();
    await expect(page.getByText(/pre-written results/)).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.getByText(/pre-written results/)).toBeVisible();
  });

  test("opens the demo workspace", async ({ page }) => {
    await holdScripts(page);
    await page.goto("/login", { waitUntil: "commit" });
    await page.getByRole("button", { name: "Open the demo workspace" }).click();
    await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
  });
});
