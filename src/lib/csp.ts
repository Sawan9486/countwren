import { createHash } from "node:crypto";
import { KEEP_EARLY_TAPS } from "./early-taps.ts";

const earlyTaps = createHash("sha256").update(KEEP_EARLY_TAPS).digest("base64");

/**
 * What a page of the app may load. A visitor's key can be in the page's memory, so scripts run
 * only when this server marked them, and the page can talk to two places: this app and, when
 * visitors may bring a key, the AI service.
 */
export function contentPolicy(nonce: string, options: { ownKey: boolean; dev: boolean }): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'sha256-${earlyTaps}' 'wasm-unsafe-eval'${options.dev ? " 'unsafe-eval'" : ""}`,
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    `connect-src 'self'${options.ownKey ? " https://api.anthropic.com" : ""}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
