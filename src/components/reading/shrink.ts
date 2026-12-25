/** Tried in turn: the first copy under the limit is sent. Print stays readable at the last one. */
const LONG_EDGES = [3000, 2400, 1800];

/**
 * Phone photos are often over the size limit. Those are made smaller here, in the browser, before
 * they are sent. Everything else, PDFs and smaller photos, goes exactly as it is.
 */
export async function shrinkPhoto(file: File, maxBytes: number): Promise<File> {
  if (file.size <= maxBytes || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const picture = await createImageBitmap(file);
    let smaller = file;
    for (const edge of LONG_EDGES) {
      const blob = await jpegOf(picture, edge);
      if (!blob) break;
      smaller = new File([blob], file.name, { type: "image/jpeg" });
      if (smaller.size <= maxBytes) break;
    }
    picture.close();
    return smaller;
  } catch {
    return file; // the server says what is wrong with it
  }
}

function jpegOf(picture: ImageBitmap, longEdge: number): Promise<Blob | null> {
  const scale = Math.min(1, longEdge / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.85));
}
