import { readFileSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";
import { PDFDocument, PDFName, PDFString } from "pdf-lib";
import { openCard, openDemo, resetDemo, watchOutside } from "./demo";
import { accessibilityProblems, looseHeadings, settled } from "./page-checks";

test.beforeEach(resetDemo);

const KEY = "test-only-own-key-0123456789";
const SERVICE = "https://api.anthropic.com/v1/messages";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

/** A page nobody has seen before, so it isn't one of the samples. */
async function invoice(tricks = false): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let n = 1; n <= 2; n++) {
    const page = doc.addPage([595, 842]);
    page.drawText(`Invoice 77, page ${n}`, { x: 60, y: 760, size: 24 });
    if (!tricks) continue;
    const link = doc.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: [0, 0, 595, 842],
      A: { S: "URI", URI: PDFString.of("https://outside.example.com/link") },
    });
    page.node.set(PDFName.of("Annots"), doc.context.obj([doc.context.register(link)]));
  }
  if (tricks) {
    doc.addJavaScript("open", "app.alert('hello'); window.tricked = true;");
    doc.catalog.set(
      PDFName.of("OpenAction"),
      doc.context.obj({ S: "URI", URI: PDFString.of("https://outside.example.com/open") }),
    );
  }
  return Buffer.from(await doc.save());
}

const addFile = (page: Page, name: string, buffer: Buffer) =>
  page
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name, mimeType: "application/pdf", buffer });

async function useKey(page: Page, key = KEY) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Anthropic API key").fill(key);
  await dialog.getByRole("button", { name: "Use this key in this tab" }).click();
}

/** What the service would say: a reading of our own with a total that is wrong. */
function reading(): string {
  const { output } = JSON.parse(readFileSync("fixtures/ai/extract/S03.json", "utf8"));
  output.supplier.name = "Test Supplier Ltd";
  output.invoice_number = "77";
  return JSON.stringify(output);
}
const answer = (route: Route) =>
  route.fulfill({
    headers: CORS,
    json: {
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: "claude-opus-5-6",
      stop_reason: "end_turn",
      stop_sequence: null,
      content: [{ type: "text", text: reading() }],
      usage: { input_tokens: 2500, output_tokens: 1200 },
    },
  });

test("a visitor's own file is read with their key, and the key goes to the service only", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const outside = await watchOutside(page);
  // Everything the page could remember a key with writes down what it is given.
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (...args) {
      seen.push(args.join(" "));
      return set.apply(this, args);
    };
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      seen.push("indexedDB");
      return open.apply(this, args);
    };
  });
  const said: string[] = [];
  page.on("console", (message) => said.push(message.text()));
  const toApp: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith("https://api.anthropic.com")) return;
    const headers = JSON.stringify(request.headers());
    toApp.push(`${request.url()} ${headers} ${request.postDataBuffer()?.toString("latin1") ?? ""}`);
  });
  let sentKey: string | undefined;
  let body: Record<string, unknown> = {};
  await page.route(`${SERVICE}*`, async (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ headers: CORS });
    sentKey = route.request().headers().authorization;
    body = route.request().postDataJSON();
    await answer(route);
  });

  await openDemo(page);
  await addFile(page, "mine.pdf", await invoice());
  await expect(page.getByText(/This file isn't one of the 19 samples/)).toBeVisible();
  await page.getByRole("button", { name: "Add your key" }).click();
  // Said before anybody types: where the key goes, and that it is forgotten.
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Your key stays in this tab's memory");
  await expect(dialog.getByLabel("Anthropic API key")).toHaveAccessibleDescription(
    /never receives the key/,
  );
  await settled(page);
  expect(await accessibilityProblems(page)).toEqual([]);
  expect(await looseHeadings(page)).toEqual([]);
  await useKey(page);
  await expect(page.getByRole("button", { name: "Using your key" }).first()).toBeVisible();
  await expect(page.getByText("1 of 1 read, 1 needs attention")).toBeVisible();
  await expect(page.getByText(/^9 to check/)).toBeVisible();

  expect(sentKey).toBe(`Bearer ${KEY}`);
  expect(body).toMatchObject({ model: "claude-opus-5-6", max_tokens: 16000 });
  expect(JSON.stringify(body.messages)).toContain('"type":"document"');
  await openCard(page, /Test Supplier/);
  await expect(page.getByText("The subtotal is $63.00 too high")).toBeVisible();
  await expect(page.getByText(/Read with your own key/)).toBeVisible();

  expect(toApp.length).toBeGreaterThan(10);
  expect(toApp.filter((request) => request.includes(KEY))).toEqual([]);
  expect(new Set(outside.map((url) => new URL(url).origin))).toEqual(
    new Set(["https://api.anthropic.com"]),
  );
  expect(said.join("\n")).not.toContain(KEY);
  const kept = await page.evaluate(() =>
    JSON.stringify([
      (window as unknown as { seen: string[] }).seen,
      { ...localStorage },
      { ...sessionStorage },
      document.cookie,
      location.href,
      history.state,
      document.documentElement.outerHTML,
      [...document.querySelectorAll("input")].map((input) => input.value),
    ]),
  );
  expect(kept).not.toContain(KEY);
  expect(kept).not.toContain("indexedDB");

  await page.reload();
  await expect(
    page.getByRole("button", { name: "Demo mode: sample results" }).first(),
  ).toBeVisible();
});

test("a key that isn't accepted says so, and the document stays unread", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await watchOutside(page);
  await page.route(`${SERVICE}*`, (route) =>
    route.request().method() === "OPTIONS"
      ? route.fulfill({ headers: CORS })
      : route.fulfill({
          status: 401,
          headers: CORS,
          json: { type: "error", error: { type: "authentication_error", message: "invalid" } },
        }),
  );
  await openDemo(page);
  const uploaded = page.waitForResponse(
    async (response) =>
      response.url().endsWith("/api/uploads") && (await response.text()).includes('"uploaded"'),
  );
  await addFile(page, "mine.pdf", await invoice());
  await page.getByRole("button", { name: "Add your key" }).click();
  await useKey(page);
  await expect(
    page.getByText("Anthropic didn't accept that key. Check it and try again."),
  ).toBeVisible();
  await expect(page.getByLabel("Anthropic API key")).toHaveValue("");
  const [{ id }] = (await (await uploaded).json()).documents;
  await page.goto(`/app/documents/${id}`);
  await expect(page.getByRole("heading", { name: "Not read yet" })).toBeVisible();
  await expect(page.getByText(/Checks pass/)).toHaveCount(0);
});

test("the pages of a visitor's own PDF are drawn, and nothing inside it runs", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const outside = await watchOutside(page);
  await openDemo(page);
  const upload = await page.request.post("/api/uploads", {
    headers: { "X-Countwren-Byok": "1" },
    multipart: {
      files: { name: "tricky.pdf", mimeType: "application/pdf", buffer: await invoice(true) },
    },
  });
  const [{ id }] = (await upload.json()).documents;
  const answerPage = await page.goto(`/app/documents/${id}`);
  const policy = answerPage!.headers()["content-security-policy"]!;
  expect(policy).toContain("connect-src 'self' https://api.anthropic.com;");
  expect(policy).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
  const canvas = page.locator("main canvas").first();
  await expect(canvas).toBeVisible();
  // Something is drawn: not every point has the same colour.
  await expect
    .poll(() =>
      canvas.evaluate((node: HTMLCanvasElement) => {
        const { data } = node.getContext("2d")!.getImageData(0, 0, node.width, node.height);
        return new Set(new Uint32Array(data.buffer)).size;
      }),
    )
    .toBeGreaterThan(5);
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await expect(page.locator("main iframe, main embed, main object")).toHaveCount(0);
  await expect(page.locator('main a[href*="example.com"]')).toHaveCount(0);
  await page.mouse.click(700, 400);
  await page.waitForTimeout(500);
  expect(page.url()).toContain(`/app/documents/${id}`);
  expect(await page.evaluate(() => "tricked" in window)).toBe(false);
  expect(outside).toEqual([]);
  await settled(page);
  expect(await accessibilityProblems(page)).toEqual([]);

  // Everybody shares the demo account, but not each other's files.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await openDemo(otherPage);
  expect((await other.request.get(`/api/documents/${id}/file`)).status()).toBe(404);
  await otherPage.goto(`/app/documents/${id}`);
  await expect(otherPage.getByText("That document isn't here")).toBeVisible();
  await expect(otherPage.getByText("tricky.pdf")).toHaveCount(0);
  await other.close();
});
