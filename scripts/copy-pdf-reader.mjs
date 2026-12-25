// Copies the parts of the PDF reader that the browser fetches while running, so that they come
// from our own address. The script engine that the package also ships stays out on purpose.
import { cpSync, mkdirSync, rmSync } from "node:fs";

const from = "node_modules/pdfjs-dist";
const to = "public/pdf-reader";

rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
cpSync(`${from}/legacy/build/pdf.worker.min.mjs`, `${to}/worker.mjs`);
for (const folder of ["cmaps", "standard_fonts", "iccs"])
  cpSync(`${from}/${folder}`, `${to}/${folder}`, { recursive: true });
cpSync(`${from}/wasm`, `${to}/wasm`, {
  recursive: true,
  filter: (path) => !/quickjs/i.test(path),
});
cpSync(`${from}/LICENSE`, `${to}/LICENSE`);
