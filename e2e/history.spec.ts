import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { openDemo, resetDemo } from "./demo";
import { accessibilityProblems, checkPage, settled } from "./page-checks";

test.beforeEach(resetDemo);

const rows = (page: Page) => page.getByRole("table").locator("tbody tr");

test("history narrows by tab, words and filters, and the address remembers", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("link", { name: "History" }).click();
  await expect(rows(page)).toHaveCount(19);
  await page.getByRole("link", { name: "Ready 7" }).click();
  await expect(rows(page)).toHaveCount(7);

  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByLabel("Currency").click();
  await page.getByRole("option", { name: "USD" }).click();
  await page.getByLabel("Total from").fill("a lot");
  await page.getByRole("button", { name: "Show documents" }).click();
  await expect(page.getByText("Type an amount like 99.50.")).toBeVisible();
  await page.getByLabel("Total from").fill("1");
  await page.getByRole("button", { name: "Show documents" }).click();
  await page.waitForURL(/status=ready&currency=USD&min=1$/);
  const count = await rows(page).count();
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThan(7);
  const totals = page.getByRole("region", { name: "Totals" });
  await expect(totals).toContainText(`USD, ${count}`);
  await expect(totals).not.toContainText("GBP");

  await page.reload();
  await expect(rows(page)).toHaveCount(count);
  await page.getByRole("button", { name: "USD Remove filter" }).click();
  await expect(page).not.toHaveURL(/USD/);
  await page.goBack();
  await expect(rows(page)).toHaveCount(count);

  await page.getByRole("searchbox").fill("no such thing");
  await page.getByRole("searchbox").press("Enter");
  await expect(page.getByText("No documents match these filters")).toBeVisible();
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(rows(page)).toHaveCount(7);
});

test("selected documents become an Excel file and are marked as exported", async ({ page }) => {
  await openDemo(page);
  await page.goto("/app/history?status=ready");
  await page.getByRole("checkbox", { name: /D-0001/ }).check();
  await page.getByRole("checkbox", { name: /D-0002/ }).check();
  const bar = page.getByRole("region", { name: "Selected documents" });
  await expect(bar).toContainText("2 selected");
  expect(await accessibilityProblems(page)).toEqual([]);
  await bar.getByRole("button", { name: "Export" }).click();
  expect(await accessibilityProblems(page)).toEqual([]);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export and download" }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe("countwren-EX-0003.xlsx");
  await expect(
    page.getByText("Exported 2 documents to XLSX. Marked as exported.").first(),
  ).toBeVisible();
  await expect(rows(page)).toHaveCount(5);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(readFileSync(await file.path()).buffer as unknown as ExcelJS.Buffer);
  expect(book.worksheets.map((sheet) => sheet.name)).toEqual(["Documents", "Line items"]);
  expect(book.worksheets[0]!.getCell("A2").value).toBe("D-0001");

  await page.getByRole("link", { name: "Exports" }).click();
  const past = page.getByRole("list", { name: "Past exports" });
  await expect(past.getByRole("listitem")).toHaveCount(3);
  const again = page.waitForEvent("download");
  await past.getByRole("link", { name: "Download EX-0001" }).click();
  expect((await again).suggestedFilename()).toBe("countwren-EX-0001.xlsx");
});

test("only waiting documents selected: the app says why nothing can be exported", async ({
  page,
}) => {
  await openDemo(page);
  await page.goto("/app/history?status=check");
  await page.getByRole("checkbox", { name: "Select all" }).check();
  await page.getByRole("region", { name: "Selected documents" }).getByText("Export").click();
  await expect(page.getByText("Only approved documents can be exported.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Export and download" })).toHaveCount(0);
});

test("ready: one button exports everything in the list as CSV", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("link", { name: /^Ready/ }).click();
  await expect(page.getByText("7 approved, not exported yet")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
  await page.getByRole("button", { name: "Export these" }).click();
  await page.getByText("CSV, documents").click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export and download" }).click();
  const text = readFileSync(await (await downloading).path(), "utf8");
  expect(text.trim().split("\r\n")).toHaveLength(8);
  await expect(page.getByText("Nothing to export").first()).toBeVisible();
});

test("a reopened document goes back to the inbox", async ({ page }) => {
  await openDemo(page);
  await page.goto("/app/ready");
  await page.getByRole("button", { name: "Reopen" }).click();
  await page.waitForURL(/\/app\/documents\//);
  await expect(page.getByText(/^9 to check/)).toBeVisible();
});

test("a person can say whose document it is", async ({ page }) => {
  await openDemo(page);
  const picker = page.getByRole("button", { name: /^Client: / });
  await picker.click();
  const other = page.getByRole("dialog", { name: "Clients" }).getByRole("button").last();
  const name = (await other.innerText()).trim();
  await other.click();
  await expect(picker).toContainText(name);
  await page.reload();
  await expect(picker).toContainText(name);
});

test("history, ready and exports read well at every width", async ({ page }) => {
  test.setTimeout(180_000);
  await openDemo(page);
  for (const path of ["/app/history", "/app/ready", "/app/exports"]) await checkPage(page, path);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/history");
  await settled(page);
  await expect(page.getByRole("table")).toBeHidden();
  await page.getByRole("link", { name: /1,070\.00/ }).click();
  await page.waitForURL(/\/app\/documents\//);
});
