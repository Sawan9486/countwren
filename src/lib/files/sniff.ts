import { fileTypeFromBuffer } from "file-type";

/** The only types that are ever stored or served. Nothing here can carry a script into a page. */
export const MIMES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export type Mime = (typeof MIMES)[number];

export type Sniffed = Mime | "heic" | "unsupported";

/** Says what a file is from its first bytes. Its name and the type the browser claims don't count. */
export async function sniff(bytes: Uint8Array): Promise<Sniffed> {
  const mime = (await fileTypeFromBuffer(bytes).catch(() => undefined))?.mime;
  if (mime?.startsWith("image/heic") || mime?.startsWith("image/heif")) return "heic";
  return MIMES.find((known) => known === mime) ?? "unsupported";
}
