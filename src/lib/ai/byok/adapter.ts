import type { ExtractionAdapter } from "../adapter.ts";
import { toResponse } from "../live/response.ts";
import { fillTemplate, type RequestTemplate } from "../request-message.ts";

/** Two tries of 90 seconds, and a little room. */
const DEADLINE_MS = 185_000;

/**
 * Reads documents in the visitor's own browser with their own key. The key exists only inside this
 * function: nothing here can hand it out, and it goes to the AI service and nowhere else.
 */
export function byokAdapter(apiKey: string): ExtractionAdapter {
  return {
    mode: "byok",
    canRead: () => true,
    async extractDocument({ document, loadFile }) {
      // Loaded only now, so that nobody without a key downloads it.
      const [{ createClient }, { ReadError, toReadError }] = await Promise.all([
        import("../client.ts"),
        import("../errors.ts"),
      ]);
      const answer = await fetch("/api/ai/extraction-template");
      if (!answer.ok) throw new ReadError("unavailable");
      const { today, template } = (await answer.json()) as {
        today: string;
        template: RequestTemplate;
      };
      const mime = document.mime === "application/pdf" ? document.mime : "image/jpeg";
      const request = fillTemplate(template, {
        today,
        filename: document.filename,
        file: { mime, base64: toBase64(await loadFile()) },
      });
      const started = performance.now();
      try {
        const message = await createClient(apiKey, { inBrowser: true }).create(request, {
          signal: AbortSignal.timeout(DEADLINE_MS),
        });
        return toResponse(message, Math.round(performance.now() - started));
      } catch (error) {
        throw toReadError(error);
      }
    },
  };
}

function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
