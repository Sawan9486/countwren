import type { ExtractionAdapter } from "../adapter.ts";
import type { MessagesClient } from "../client.ts";
import { toReadError } from "../errors.ts";
import { buildRequest } from "../request.ts";
import { toResponse } from "./response.ts";

/** A slow first try and its retry together must end before the server stops the route at 120 s. */
const DEADLINE_MS = 110_000;

/** Reads any document with the server's key. */
export function liveAdapter(client: MessagesClient, model: string): ExtractionAdapter {
  return {
    mode: "live",
    canRead: () => true,
    async extractDocument({ document, today, loadFile }) {
      const bytes = await loadFile();
      // Photos are always sent as the scaled JPEG copy.
      const mime = document.mime === "application/pdf" ? document.mime : "image/jpeg";
      const request = buildRequest({
        model,
        today,
        filename: document.filename,
        file: { mime, base64: Buffer.from(bytes).toString("base64") },
      });
      const started = performance.now();
      try {
        const message = await client.create(request, { signal: AbortSignal.timeout(DEADLINE_MS) });
        return toResponse(message, Math.round(performance.now() - started));
      } catch (error) {
        throw toReadError(error);
      }
    },
  };
}
