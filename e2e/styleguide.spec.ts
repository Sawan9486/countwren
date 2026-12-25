import { expect, test } from "@playwright/test";
import { accessibilityProblems, looseHeadings, sidewaysScroll } from "./page-checks";

const PAGES = ["/", "/styleguide", "/styleguide/screen"];

for (const path of PAGES) {
  test(`${path} has no accessibility problems`, async ({ page }) => {
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      expect(await accessibilityProblems(page), `${width} px`).toEqual([]);
    }
  });

  test(`${path} never leaves one word alone, and never scrolls sideways`, async ({ page }) => {
    for (const width of [320, 375, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      expect(await looseHeadings(page), `${width} px`).toEqual([]);
      expect(await sidewaysScroll(page), `${width} px`).toBe(0);
    }
  });
}

test("on a phone, the document and its fields are tabs", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/styleguide/screen");
  await expect(page.getByRole("heading", { name: "Check this invoice" })).toBeVisible();
  await page.getByRole("tab", { name: "Document" }).click();
  await expect(page.getByAltText(/S03-/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Check this invoice" })).toBeHidden();
  await page.getByRole("link", { name: "Back to the inbox" }).click();
  await expect(page).toHaveURL(/\/styleguide$/);
});

test("a wrong amount is refused in words and a clear one is formatted", async ({ page }) => {
  await page.goto("/styleguide");
  const money = page.getByLabel(/^Money/);
  await money.fill("1.070,00");
  await money.blur();
  await expect(page.getByText(/isn't a clear amount/)).toBeVisible();
  await money.fill("99000.5");
  await money.blur();
  await expect(money).toHaveValue("₹99,000.50");
});

test("an unclear date asks which one it is", async ({ page }) => {
  await page.goto("/styleguide");
  const choice = page.getByRole("group", { name: "Which date is it?" });
  await choice.getByRole("button", { name: "11 Apr" }).click();
  await expect(choice).toBeHidden();
});
