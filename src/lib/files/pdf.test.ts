import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { expect, test } from "vitest";
import { checkPdf } from "./pdf";

const md5 = (...parts: Uint8Array[]) => createHash("md5").update(Buffer.concat(parts)).digest();

function rc4(key: Uint8Array, data: Uint8Array): Buffer {
  const s = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + s[i]! + key[i % key.length]!) % 256;
    [s[i], s[j]] = [s[j]!, s[i]!];
  }
  let i = 0;
  let j = 0;
  return Buffer.from(
    data.map((byte) => {
      i = (i + 1) % 256;
      j = (j + s[i]!) % 256;
      [s[i], s[j]] = [s[j]!, s[i]!];
      return byte ^ s[(s[i]! + s[j]!) % 256]!;
    }),
  );
}

/** The oldest standard PDF encryption (40-bit), written out by hand: no tool here can make one. */
function encrypted(password: string): Uint8Array {
  const pad = Buffer.from(
    "28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a",
    "hex",
  );
  const padded = (text: string) => Buffer.concat([Buffer.from(text), pad]).subarray(0, 32);
  const id = md5(Buffer.from(password));
  const owner = rc4(md5(padded("owner")).subarray(0, 5), padded(password));
  const permissions = Buffer.from([0xfc, 0xff, 0xff, 0xff]);
  const key = md5(padded(password), owner, permissions, id).subarray(0, 5);
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>",
    `<</Filter/Standard/V 1/R 2/P -4/O<${owner.toString("hex")}>/U<${rc4(key, pad).toString("hex")}>>>`,
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const at = body.length;
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return at;
  });
  const start = body.length;
  body += `xref\n0 5\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}`;
  body += `trailer\n<</Size 5/Root 1 0 R/Encrypt 4 0 R/ID[<${id.toString("hex")}><${id.toString("hex")}>]>>\nstartxref\n${start}\n%%EOF`;
  return Buffer.from(body, "latin1");
}

async function plain(pages: number) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage();
  return doc.save();
}

test("counts pages", async () => {
  expect(await checkPdf(await plain(3))).toEqual({ ok: true, pages: 3 });
});

test("a PDF that needs a password is locked", async () => {
  expect(await checkPdf(encrypted("secret"))).toEqual({ ok: false, reason: "locked" });
});

test("so is one that opens without a password but is encrypted", async () => {
  expect(await checkPdf(encrypted(""))).toEqual({ ok: false, reason: "locked" });
});

test("a file that takes too long is given up", async () => {
  expect(await checkPdf(await plain(1), 1)).toEqual({ ok: false, reason: "broken" });
});
