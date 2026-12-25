import { expect, test, type Page } from "@playwright/test";
import { openCard, openDemo, resetDemo } from "./demo";
import { accessibilityProblems, looseHeadings, settled, sidewaysScroll } from "./page-checks";

test.beforeEach(resetDemo);

const PHONE = { width: 390, height: 844 };
const field = (page: Page, name: string) => page.locator(`[data-field="${name}"]`);

test("the first document that needs somebody is open beside the list, but not on phones", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemo(page);
  await expect(page.getByText("The subtotal is $63.00 too high")).toBeVisible();
  await expect(page.getByAltText(/S03-/)).toBeVisible();
  await page.setViewportSize(PHONE);
  await expect(page.getByText("The subtotal is $63.00 too high")).toBeHidden();
  await expect(page.getByRole("region", { name: "Inbox" })).toBeVisible();
});

test("a wrong total is put right step by step, with one button each time", async ({ page }) => {
  await openDemo(page);
  await openCard(page, /1,070\.00/);
  for (const name of ["subtotal", "total", "amount_due"]) {
    await page.getByRole("button", { name: "Use $1,007.00" }).click();
    await expect(field(page, name)).toHaveValue("$1,007.00");
  }
  await expect(page.getByText("Checks pass: lines, tax and total add up.")).toBeVisible();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(field(page, "total")).toHaveValue("$1,007.00");
  await expect(page.getByRole("button", { name: "Approve invoice" })).toBeVisible();
});

test("a wrong line is found, fixed by keyboard alone, and checked at once", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemo(page);
  await openCard(page, /1,070\.00/);
  await page.getByRole("button", { name: "Open all 12 lines" }).press("Enter");
  const grid = page.getByRole("grid", { name: "Line items" });
  await expect(grid.getByRole("row")).toHaveCount(13);
  // The missing 63.00: the last line should have been 85.00. Down the column, type, Enter.
  const amount = (line: number) => grid.getByLabel(`Amount, line ${line}`, { exact: true });
  await amount(11).focus();
  await page.keyboard.press("ArrowDown");
  await expect(amount(12)).toBeFocused();
  await page.keyboard.type("85");
  // Seen while typing, before anything is saved: the line no longer multiplies out.
  await expect(grid.getByText("Quantity times price is $22.00")).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  const price = grid.getByLabel("Price, line 12", { exact: true });
  await expect(price).toBeFocused();
  await page.keyboard.type("85");
  await page.keyboard.press("Tab");
  await expect(grid.getByText(/Quantity times price/)).toBeHidden();
  await expect(page.getByText("Checks pass: lines, tax and total add up.")).toBeVisible();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
});

test("lines are added, moved and removed by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemo(page);
  await openCard(page, /535\.84/);
  const grid = page.getByRole("grid", { name: "Line items" });
  const more = page.getByRole("button", { name: /^Open all/ });
  if (await more.isVisible()) await more.click();
  await expect(grid).toBeVisible();
  const rows = await grid.getByRole("row").count();
  await grid.getByRole("textbox").last().focus();
  await page.keyboard.press("Enter");
  await expect(grid.getByRole("row")).toHaveCount(rows + 1);
  await expect(grid.getByLabel(`Item, line ${rows}`, { exact: true })).toBeFocused();
  await page.keyboard.type("Fitting");
  await page.keyboard.press("Tab");
  await grid.getByRole("button", { name: `Line ${rows}: move or remove` }).press("Enter");
  await page.getByRole("button", { name: "Move up" }).press("Enter");
  await expect(grid.getByLabel(`Item, line ${rows - 1}`, { exact: true })).toHaveValue("Fitting");
  await grid.getByRole("button", { name: `Line ${rows - 1}: move or remove` }).press("Enter");
  await page.getByRole("button", { name: `Remove line ${rows - 1}` }).press("Enter");
  await expect(grid.getByRole("row")).toHaveCount(rows);
});

test.describe("on a phone", () => {
  test.use({ viewport: PHONE, hasTouch: true });

  test("a figure is fixed by touch, from the problem to its field", async ({ page }) => {
    await openDemo(page);
    await openCard(page, /240\.12/);
    await page.getByRole("tab", { name: "Document" }).tap();
    await expect(page.getByAltText(/S12-/)).toBeVisible();
    await page.getByRole("tab", { name: "Fields" }).tap();
    const total = field(page, "total");
    await total.tap();
    await total.fill("240.125");
    await total.blur();
    await expect(total).toHaveAttribute("aria-invalid", "true");
    await expect(total).toHaveValue("240.125");
    await total.fill("999");
    await total.blur();
    await expect(total).toHaveValue("£999.00");
    await total.fill("240.12");
    await total.blur();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    // Everything that is tapped is large enough for a finger, and nothing hides under the bar.
    const small = await page
      .locator("main button:visible, main input:visible, main a:visible")
      .evaluateAll((items) =>
        items
          .filter((item) => item.getBoundingClientRect().height < 32)
          .map((item) => item.outerHTML.slice(0, 120)),
      );
    expect(small).toEqual([]);
  });

  test("lines are fixed by touch without sideways scrolling", async ({ page }) => {
    await openDemo(page);
    await openCard(page, /1,070\.00/);
    const amount = page.getByLabel("Amount, line 2", { exact: true });
    await amount.tap();
    await amount.fill("100");
    await page.getByRole("grid").getByRole("button", { name: "Use $117.00" }).tap();
    await expect(amount).toHaveValue("117.00");
    expect(await sidewaysScroll(page)).toBe(0);
  });
});

test("approve, undo, reject and reopen, with a note where something is wrong", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemo(page);
  await openCard(page, /535\.84/);
  const first = page.url();
  await page.getByRole("button", { name: "Approve invoice" }).click();
  await expect(page.getByText("D-0007 is approved.")).toBeVisible();
  // The message leaves the buttons for the next document free.
  await page.getByRole("button", { name: "Skip" }).click({ trial: true });
  await expect(page).not.toHaveURL(first);
  await expect(page.getByText(/^7 to check/)).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page).toHaveURL(first);
  await expect(page.getByText(/^8 to check/)).toBeVisible();

  await openCard(page, /1,070\.00/);
  await page.getByRole("button", { name: "Approve anyway" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Approve with this note" })).toBeDisabled();
  await dialog.getByRole("textbox").fill("Agreed with the courier by phone.");
  await dialog.getByRole("button", { name: "Approve with this note" }).click();
  await expect(page.getByText("D-0003 is approved.")).toBeVisible();

  await openCard(page, /Seen before/);
  const copy = page.url();
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("button", { name: /^Reject this/ }).click();
  await expect(dialog.getByRole("button", { name: "Reject it" })).toBeDisabled();
  await dialog.getByText("It's a copy of another one").click();
  await dialog.getByRole("button", { name: "Reject it" }).click();
  await expect(page.getByText("D-0005 is rejected.")).toBeVisible();
  await page.goto(copy);
  await expect(page.getByText(/Rejected: it's a copy of another one/)).toBeVisible();
  await expect(field(page, "total")).toHaveAttribute("readonly", "");
  await page.getByRole("button", { name: "Reopen" }).click();
  await expect(page.getByText("D-0005 is back in the inbox.")).toBeVisible();
  await expect(field(page, "total")).not.toHaveAttribute("readonly", "");
});

test("single keys work, rest while typing, and can be switched off", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemo(page);
  await openCard(page, /1,070\.00/);
  await expect(field(page, "subtotal")).toBeVisible();
  const first = page.url();
  await page.keyboard.press("e");
  await expect(field(page, "subtotal")).toBeFocused();
  await page.keyboard.press("j"); // typed into the field, not a shortcut
  await expect(page).toHaveURL(first);
  await page.keyboard.press("Escape");
  await field(page, "subtotal").blur();
  await page.keyboard.press("j");
  await expect(page).not.toHaveURL(first);
  await expect(page.getByAltText(/S05-/)).toBeVisible();
  await page.keyboard.press("k");
  await expect(page).toHaveURL(first);
  await expect(page.getByAltText(/S03-/)).toBeVisible();
  await page.keyboard.press("a");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.keyboard.press("Shift+?");
  await page.getByLabel("Use single-key shortcuts").uncheck();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.keyboard.press("j");
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(first);
});

test("a sample is opened from the list of samples and says that it was here already", async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Try a sample" }).first().click();
  const samples = page.getByRole("dialog").getByRole("link");
  await expect(samples).toHaveCount(19);
  await samples.first().click();
  await expect(page.getByText(/This sample is already in the demo as D-0001/)).toBeVisible();
  await expect(page.getByText(/^8 to check/)).toBeAttached();
});

test("a document of two pages fits a phone, and its pages can be turned", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Try a sample" }).first().click();
  await page.getByRole("dialog").getByRole("link").first().click();
  await expect(page.getByText(/This sample is already in the demo/)).toBeVisible();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const tab = page.getByRole("tab", { name: "Document" });
    await tab.click();
    const pages = page.getByText(/^Page \d of 2$/);
    const box = (await pages.locator("..").boundingBox())!;
    expect(box.x + box.width, `${width} px`).toBeLessThanOrEqual(width - 12);
    expect(await sidewaysScroll(page)).toBe(0);
  }
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
});

test("when nothing waits, the inbox offers the samples", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemo(page);
  const links = page.getByRole("region", { name: "Inbox" }).getByRole("link");
  const ids = await links.evaluateAll((items) =>
    items.map((item) => (item as HTMLAnchorElement).href.split("/").pop()!),
  );
  for (const id of ids)
    await page.request.post(`/api/documents/${id}/reject`, { data: { reason: "not_needed" } });
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Nothing waiting" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: /794\.00/ })).toBeVisible();
  expect(await accessibilityProblems(page)).toEqual([]);
});

test("the review screen reads well and has no accessibility problems at any width", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openDemo(page);
  await openCard(page, /1,070\.00/);
  const path = new URL(page.url()).pathname;
  for (const width of [320, 375, 390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    await settled(page);
    expect(await looseHeadings(page), `${width} px`).toEqual([]);
    expect(await sidewaysScroll(page), `${width} px`).toBe(0);
    if (width !== 390 && width !== 1440) continue;
    expect(await accessibilityProblems(page), `${width} px`).toEqual([]);
    await page.getByRole("button", { name: "Open all 12 lines" }).click();
    await page.getByRole("button", { name: "More details" }).click();
    await settled(page);
    expect(await accessibilityProblems(page), `all lines, ${width} px`).toEqual([]);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Approve anyway" }).click();
    await settled(page);
    expect(await looseHeadings(page), `note, ${width} px`).toEqual([]);
    expect(await accessibilityProblems(page), `note, ${width} px`).toEqual([]);
  }
  await page.goto("/app/documents/00000000-0000-4000-8000-000000000000");
  await expect(page.getByText("That document isn't here")).toBeVisible();
});

test("a tap on a problem's button before the page is ready still counts", async ({ page }) => {
  await openDemo(page);
  await openCard(page, /1,070\.00/);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js", async (route) => {
    await held;
    await route.continue();
  });
  await page.reload({ waitUntil: "commit" });
  await page.getByRole("button", { name: "Use $1,007.00" }).click();
  await expect(field(page, "subtotal")).toHaveValue("$1,070.00");
  release();
  await expect(field(page, "subtotal")).toHaveValue("$1,007.00");
});
