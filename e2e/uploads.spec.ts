import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { resetDemo } from "./demo";

// The same routes as in the integration tests, once more in the built app: there the PDF reader
// and the sample files are looked up on disk, which only the real server can prove.
test.beforeEach(resetDemo);

test("uploads in the built app", async ({ page, browser }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Open the demo workspace" }).click();
  await page.waitForURL("/app");

  const doc = await PDFDocument.create();
  doc.addPage();
  const buffer = Buffer.from(await doc.save());
  const send = (headers: Record<string, string>) =>
    page.request.post("/api/uploads", {
      headers,
      multipart: { files: { name: "bill.pdf", mimeType: "application/pdf", buffer } },
    });

  const refused = await (await send({})).json();
  expect(refused.documents[0]).toMatchObject({ reason: "not_a_sample" });

  const stored = await (await send({ "X-Countwren-Byok": "1" })).json();
  expect(stored.documents[0]).toMatchObject({ status: "uploaded", ref: "D-0020" });
  const path = `/api/documents/${stored.documents[0].id}/file`;
  const file = await page.request.get(path);
  expect(await file.body()).toEqual(buffer);
  expect(file.headers()).toMatchObject({
    "content-type": "application/pdf",
    "x-content-type-options": "nosniff",
    "cache-control": "private, no-store",
  });
  const stranger = await browser.newContext();
  expect((await stranger.request.get(path)).status()).toBe(401);
  await stranger.close();

  // Every sample is already in the demo workspace, so it is recognised and not added again.
  const sample = JSON.parse(readFileSync("scripts/samples/checksums.json", "utf8")).S03;
  const again = await page.request.post("/api/uploads", {
    multipart: {
      files: { name: "a.pdf", mimeType: "application/pdf", buffer: readFileSync(sample.path) },
    },
  });
  const { documents } = await again.json();
  expect(documents[0]).toMatchObject({ status: "duplicate", ref: "D-0003" });
  const bundled = await page.request.get(`/api/documents/${documents[0].id}/file`);
  expect(await bundled.body()).toEqual(readFileSync(sample.path));

  expect((await page.request.get("/api/cron/purge-uploads")).status()).toBe(401);
});
