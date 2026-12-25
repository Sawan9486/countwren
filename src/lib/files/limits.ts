export const MAX_FILES = 20;
/** The host takes 4.5 MB per request on its free plan, and the browser sends one file per request. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_FILE_SIZE = "4 MB";
export const MAX_PDF_PAGES = 10;
/** A small photo file can unpack into a huge picture. A 48-megapixel phone photo still fits. */
export const MAX_PIXELS = 50_000_000;
/** One request: a file of the largest size, plus room for the form around it. */
export const MAX_UPLOAD_BYTES = MAX_FILE_BYTES + 256 * 1024;
