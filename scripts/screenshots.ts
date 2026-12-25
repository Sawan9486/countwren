// node scripts/screenshots.ts <base url> <folder> : pictures of the running app, straight from it.
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const [base = "http://localhost:3202", folder = "screenshots"] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const SHOTS = [
  { path: "/", name: "home", widths: [375, 1440], full: true },
  { path: "/styleguide", name: "styleguide", widths: [375, 1440], full: true },
  { path: "/styleguide/screen", name: "main-screen", widths: [390, 768, 1280, 1440], full: false },
  { path: "/login", name: "login", widths: [390, 1440], full: true },
  { path: "/app", name: "inbox", widths: [390, 768, 1440], full: false, demo: true },
  { path: "S03", name: "document", widths: [390, 1440], full: false, demo: true },
];
const browser = await chromium.launch();

// Signs in as the demo visitor once, and finds the address of the flagged sample.
const visitor = await browser.newContext();
const signIn = await visitor.newPage();
await signIn.goto(`${base}/login`);
await signIn.getByRole("button", { name: "Open the demo workspace" }).click();
const flagged = signIn.getByRole("link", { name: /1,070\.00/ });
await flagged.waitFor();
const flaggedPath = (await flagged.getAttribute("href"))!;
const demoState = await visitor.storageState();
await visitor.close();

/** The browser can't draw pictures taller than 16,384 pixels, so very long pages get a lower scale. */
async function fullPageScale(
  url: string,
  width: number,
  storageState?: typeof demoState,
): Promise<number> {
  const page = await browser.newPage({ viewport: { width, height: 900 }, storageState });
  await page.goto(url);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.close();
  return Math.min(2, Math.floor((16_000 / height) * 10) / 10);
}

for (const { path: given, name, widths, full, demo } of SHOTS)
  for (const width of widths) {
    const path = given === "S03" ? flaggedPath : given;
    const storageState = demo ? demoState : undefined;
    const height = width < 768 ? 844 : width === 768 ? 1024 : width === 1280 ? 800 : 900;
    const scale = full ? await fullPageScale(base + path, width, storageState) : 2;
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: scale,
      storageState,
    });
    await page.goto(base + path, { waitUntil: "load" });
    await page.locator("[data-loading]").waitFor({ state: "detached" });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((image) => image.decode().catch(() => null)));
    });
    await page.screenshot({ path: `${folder}/${name}-${width}.png`, fullPage: full });
    await page.close();
  }
await browser.close();
