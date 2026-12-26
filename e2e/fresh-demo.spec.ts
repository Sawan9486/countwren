import { expect, test, type Page } from "@playwright/test";
import { openCard, openDemo, quietFor, resetDemo } from "./demo";
import { settled } from "./page-checks";

test.beforeEach(resetDemo);

const PROBLEM = /subtotal is \$63\.00/;

/** What a visitor does with the first invoice: presses its one button. Saving follows a moment later. */
async function halfFix(page: Page) {
  await page.getByRole("button", { name: "Use $1,007.00" }).click();
  await expect(page.getByRole("heading", { name: PROBLEM })).toBeHidden();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
}
const fromFrontPage = async (page: Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open the demo workspace" }).first().click();
  await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
};

test("the next visitor finds a fresh demo after a quiet half hour, not before", async ({
  page,
  browser,
}) => {
  await openDemo(page);
  await openCard(page, /1,070\.00/);
  await halfFix(page);
  const next = await browser.newPage();
  await fromFrontPage(next);
  await settled(next);
  await expect(next.getByRole("heading", { name: PROBLEM })).toBeHidden();
  await next.context().clearCookies();

  await quietFor(40);
  await fromFrontPage(next);
  await expect(next.getByRole("heading", { name: PROBLEM })).toBeVisible();
  await expect(next.getByText("8 to check, 5 need you")).toBeVisible();

  // The button does the same for somebody who is still signed in, and so does the sign-in page.
  await halfFix(next);
  await quietFor(40);
  await fromFrontPage(page);
  await expect(page.getByRole("heading", { name: PROBLEM })).toBeVisible();

  await halfFix(page);
  await quietFor(40);
  await next.context().clearCookies();
  await openDemo(next);
  await expect(next.getByRole("heading", { name: PROBLEM })).toBeVisible();
  await next.close();
});

test("a page that is being read says so, once a minute at most", async ({ page }) => {
  await page.clock.install();
  await openDemo(page);
  const said: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/active")) said.push(request.method());
  });
  await page.mouse.move(200, 200);
  expect(said).toEqual([]);
  await page.clock.fastForward("02:00");
  const answer = page.waitForResponse("**/api/active");
  await page.mouse.move(300, 300);
  await page.mouse.move(320, 320);
  expect((await answer).status()).toBe(204);
  expect(said).toEqual(["POST"]);
});
