import { createHash } from "node:crypto";
import { KEEP_EARLY_TAPS } from "./early-taps.ts";

const earlyTaps = createHash("sha256").update(KEEP_EARLY_TAPS).digest("base64");

/** The same for every page. */
const policy = (scripts: string, connect = "") =>
  [
    "default-src 'self'",
    `script-src 'self' ${scripts} 'wasm-unsafe-eval'`,
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    `connect-src 'self'${connect}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

/**
 * What a page of the app may load. A visitor's key can be in the page's memory, so scripts run
 * only when this server marked them, and the page can talk to two places: this app and, when
 * visitors may bring a key, the AI service.
 */
export function contentPolicy(nonce: string, options: { ownKey: boolean; dev: boolean }): string {
  return policy(
    `'nonce-${nonce}' 'sha256-${earlyTaps}'${options.dev ? " 'unsafe-eval'" : ""}`,
    options.ownKey ? " https://api.anthropic.com" : "",
  );
}

/**
 * For the pages that are built once and are the same for everybody. A mark that changes with every
 * visit is impossible there, so inline scripts run. These pages show nothing a visitor typed, hold
 * no key and can talk to this app only.
 */
export const staticPolicy = (dev: boolean): string =>
  policy(`'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`);
