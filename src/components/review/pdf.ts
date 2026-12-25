import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";

const FILES = "/pdf-reader";
/** Canvases above this stop working on phones. */
const MAX_PIXELS = 16_000_000;

/**
 * Opens a PDF that this app has stored and checked. The reader only draws pictures of its pages:
 * scripts, forms and links inside the PDF are never run or followed, and every file the reader
 * needs comes from our own address.
 */
export async function openPdf(url: string): Promise<PDFDocumentLoadingTask> {
  const [reader, answer] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    fetch(url),
  ]);
  if (!answer.ok) throw new Error("no file");
  reader.GlobalWorkerOptions.workerSrc = `${FILES}/worker.mjs`;
  return reader.getDocument({
    data: await answer.arrayBuffer(),
    cMapUrl: `${FILES}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${FILES}/standard_fonts/`,
    wasmUrl: `${FILES}/wasm/`,
    iccUrl: `${FILES}/iccs/`,
    enableXfa: false,
    stopAtErrors: false,
  });
}

/** Draws one page at the width it is shown at. Gives back a way to stop. */
export function drawPage(
  pdf: PDFDocumentProxy,
  number: number,
  canvas: HTMLCanvasElement,
  width: number,
): { done: Promise<void>; stop: () => void } {
  let stopped = false;
  let cancel = () => {};
  const done = (async () => {
    const page = await pdf.getPage(number);
    if (stopped) return;
    const natural = page.getViewport({ scale: 1 });
    let scale = (width * window.devicePixelRatio) / natural.width;
    const pixels = natural.width * natural.height * scale * scale;
    if (pixels > MAX_PIXELS) scale *= Math.sqrt(MAX_PIXELS / pixels);
    const viewport = page.getViewport({ scale });
    // Drawn aside first, so that the page doesn't go white while it is zoomed.
    const sheet = document.createElement("canvas");
    sheet.width = Math.round(viewport.width);
    sheet.height = Math.round(viewport.height);
    const task = page.render({ canvas: sheet, viewport });
    cancel = () => task.cancel();
    await task.promise;
    canvas.width = sheet.width;
    canvas.height = sheet.height;
    canvas.getContext("2d")!.drawImage(sheet, 0, 0);
  })();
  return {
    done: done.catch((error: unknown) => {
      if (!stopped) throw error;
    }),
    stop: () => {
      stopped = true;
      cancel();
    },
  };
}
