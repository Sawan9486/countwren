// node scripts/landing-pictures.ts <base url> : takes the pictures of the landing page and the
// share picture from the running app. The demo workspace must be in its first state.
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { chromium, type Browser } from "@playwright/test";
import sharp from "sharp";

const [base = "http://localhost:3202"] = process.argv.slice(2);
const browser = await chromium.launch();

async function openFlagged(options: Parameters<Browser["newContext"]>[0]) {
  const page = await (await browser.newContext(options)).newPage();
  await page.goto(`${base}/login`);
  await page.getByRole("button", { name: "Open the demo workspace" }).click();
  const card = page.getByRole("region", { name: "Inbox" }).getByRole("link", { name: /1,070\.00/ });
  await page.goto(base + (await card.getAttribute("href")));
  await page.locator("[data-loading]").waitFor({ state: "detached" });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode().catch(() => null)));
  });
  await page.waitForTimeout(500);
  return page;
}

const wide = await openFlagged({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const screen = await wide.screenshot();
await sharp(screen).webp({ quality: 82 }).toFile("public/landing/screen-large.webp");
await sharp(screen).resize(1440).webp({ quality: 86 }).toFile("public/landing/screen.webp");

const phone = await openFlagged({
  viewport: { width: 390, height: 750 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
await sharp(await phone.screenshot())
  .webp({ quality: 82 })
  .toFile("public/landing/screen-phone.webp");

// The sample documents, small. The app's own thumbnails are ten times the size.
mkdirSync("public/landing/samples", { recursive: true });
for (const name of readdirSync("public/samples/thumbs"))
  await sharp(`public/samples/thumbs/${name}`)
    .resize(200)
    .webp({ quality: 70 })
    .toFile(`public/landing/samples/${name.replace(".png", ".webp")}`);

// The share picture: the headline, the mark and one figure, in the app's own fonts and colours.
// Without the page's own scripts, which would put the front page back.
const share = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  javaScriptEnabled: false,
});
await share.goto(`${base}/`);
await share.evaluate(async () => {
  const mark = document.querySelector("main svg")!.outerHTML;
  document.body.innerHTML = `
    <div style="width:1200px;height:630px;box-sizing:border-box;padding:72px 80px;background:var(--primary);color:var(--on-primary);display:flex;flex-direction:column;justify-content:space-between">
      <div style="display:flex;align-items:center;gap:24px;font-size:44px;font-weight:800;letter-spacing:-1px"><span style="zoom:2;display:flex">${mark}</span>Countwren</div>
      <div style="font-size:92px;line-height:1.05;font-weight:800;letter-spacing:-3px">Invoices in.<br>Checked numbers out.</div>
      <div style="align-self:flex-start;border-radius:24px;background:var(--error);color:var(--on-error);padding:18px 28px;font-size:34px;line-height:1.2;font-weight:800">The subtotal is <span style="font-family:'JetBrains Mono Variable'">$63.00</span> too high</div>
    </div>`;
  await document.fonts.ready;
});
writeFileSync("src/app/opengraph-image.png", await share.screenshot());
writeFileSync(
  "src/app/opengraph-image.alt.txt",
  "Countwren. Invoices in. Checked numbers out. The subtotal is $63.00 too high.",
);

const icon = Buffer.from(await (await fetch(`${base}/icon.svg`)).arrayBuffer());
await sharp(icon, { density: 400 })
  .resize(180)
  .flatten({ background: "#d6ff3f" })
  .png()
  .toFile("src/app/apple-icon.png");
await browser.close();
