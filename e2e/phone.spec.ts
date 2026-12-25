import { devices, expect, test } from "@playwright/test";
import sharp from "sharp";
import { MAX_FILE_BYTES } from "../src/lib/files/limits";
import { openDemo, resetDemo } from "./demo";

test.beforeAll(resetDemo);
const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

test("a phone offers files and the camera, and has no drop area", async ({ page }) => {
  await openDemo(page);
  await expect(page.getByLabel("Choose files")).toBeAttached();
  await expect(page.getByLabel("Take a photo")).toBeAttached();
  await expect(page.getByText("Drop invoices here")).toBeHidden();
});

test("a phone photo over the size limit is made smaller before it is sent", async ({ page }) => {
  // Noise is the hardest picture there is to make small, so one step down isn't enough.
  const photo = await sharp({
    create: {
      width: 4000,
      height: 3000,
      channels: 3,
      background: "white",
      noise: { type: "gaussian", mean: 128, sigma: 60 },
    },
  })
    .jpeg({ quality: 90 })
    .withMetadata({ orientation: 6 })
    .toBuffer();
  expect(photo.length).toBeGreaterThan(MAX_FILE_BYTES);

  // The browser doesn't tell tests what is in a sent file, so the page keeps a copy.
  await page.addInitScript(() => {
    const send = window.fetch;
    window.fetch = (address, options) => {
      if (options?.body instanceof FormData)
        Object.assign(window, { sentFile: options.body.get("files") });
      return send(address, options);
    };
  });
  await openDemo(page);
  const sending = page.waitForResponse("**/api/uploads");
  await page
    .getByLabel("Choose files")
    .setInputFiles({ name: "receipt.jpg", mimeType: "image/jpeg", buffer: photo });
  await sending;
  const sent = Buffer.from(
    await page.evaluate(async () => {
      const { sentFile } = window as unknown as { sentFile: File };
      return [...new Uint8Array(await sentFile.arrayBuffer())];
    }),
  );
  expect(sent.length).toBeLessThanOrEqual(MAX_FILE_BYTES);
  const { format, width, height, exif } = await sharp(sent).metadata();
  expect(format).toBe("jpeg");
  // Held upright, as it was taken, and still large enough to read print.
  expect(height! / width!).toBeCloseTo(4 / 3, 2);
  expect(height).toBeGreaterThanOrEqual(1800);
  // Where and when it was taken stays on the phone.
  expect(exif).toBeUndefined();
  // The server read it as a picture: it only refuses it because it isn't a sample.
  await expect(page.getByText("receipt.jpg")).toBeVisible();
  await expect(page.getByText(/isn't one of the 19 samples/)).toBeVisible();
});
