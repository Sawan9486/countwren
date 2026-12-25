import sharp from "sharp";
import { MAX_PIXELS } from "./limits.ts";

/** Long edge of the copy that is sent for reading, in pixels. */
const LONG_EDGE = 1600;

/**
 * An upright, smaller JPEG without the camera's hidden data (place, time, device).
 * Null when the picture is broken or unpacks to more pixels than any real photo has.
 */
export async function modelInput(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    return await sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: "error" })
      .rotate()
      .resize({ width: LONG_EDGE, height: LONG_EDGE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "white" })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    return null;
  }
}
