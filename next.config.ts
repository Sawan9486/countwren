import type { NextConfig } from "next";
import { staticPolicy } from "./src/lib/csp.ts";

/** Opening the demo and the daily reset put the samples back from these. */
const SAMPLES = ["./scripts/samples/data/*.json", "./public/samples/*.{pdf,jpg}"];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  serverExternalPackages: ["exceljs", "pdfjs-dist", "sharp"],
  // Read from disk while running, so the build can't see that these files are needed.
  outputFileTracingIncludes: {
    "/api/uploads": ["./node_modules/pdfjs-dist/legacy/build/*.mjs"],
    "/api/documents/[id]/extract": ["./fixtures/ai/extract/*.json", "./public/samples/*.{pdf,jpg}"],
    "/api/documents/[id]/file": ["./public/samples/*.{pdf,jpg}"],
    "/api/cron/reset-demo": SAMPLES,
    "/demo": SAMPLES,
    "/login": SAMPLES,
  },
  headers: () =>
    Promise.resolve([
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
          },
        ],
      },
      {
        // The app and sign-in get a stricter policy from proxy.ts, files and answers have their own
        // rules, and a policy on the PDF reader's code would bind the reader too.
        source: "/((?!(?:app|login|api|_next|samples|landing|pdf-reader)(?:/|$)).*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: staticPolicy(process.env.NODE_ENV === "development"),
          },
        ],
      },
    ]),
};

export default config;
