import { Worker } from "node:worker_threads";

export type PdfCheck = { ok: true; pages: number } | { ok: false; reason: "locked" | "broken" };

const TIMEOUT_MS = 10_000;

/**
 * Runs in a thread of its own. A PDF from a stranger can be built to loop or to eat memory, and
 * a timer can't stop code that never lets go of the main thread.
 */
const COUNT_PAGES = `
const { parentPort, workerData } = require("node:worker_threads");
import("pdfjs-dist/legacy/build/pdf.mjs")
  .then(async (pdfjs) => {
    const doc = await pdfjs.getDocument({
      data: workerData, verbosity: 0, disableFontFace: true, useSystemFonts: false,
      isEvalSupported: false, stopAtErrors: true,
    }).promise;
    const { info } = await doc.getMetadata();
    // Encrypted files that open without a password are still refused by the reading service.
    parentPort.postMessage(
      info.EncryptFilterName ? { ok: false, reason: "locked" } : { ok: true, pages: doc.numPages },
    );
  })
  .catch((error) => parentPort.postMessage({
    ok: false, reason: error?.name === "PasswordException" ? "locked" : "broken",
  }));
`;

export function checkPdf(bytes: Uint8Array, timeout = TIMEOUT_MS): Promise<PdfCheck> {
  return new Promise((resolve) => {
    const worker = new Worker(COUNT_PAGES, {
      eval: true,
      // A copy: the original is still needed for storing.
      workerData: new Uint8Array(bytes),
      // No access to keys or the database address.
      env: {},
      stdout: true,
      stderr: true,
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    const finish = (result: PdfCheck) => {
      clearTimeout(timer);
      resolve(result);
      void worker.terminate();
    };
    const timer = setTimeout(() => finish({ ok: false, reason: "broken" }), timeout);
    worker.once("message", finish);
    worker.once("error", () => finish({ ok: false, reason: "broken" }));
    worker.once("exit", () => finish({ ok: false, reason: "broken" }));
  });
}
