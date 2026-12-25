import type { NextConfig } from "next";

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
    "/api/cron/reset-demo": ["./scripts/samples/data/*.json", "./public/samples/*.{pdf,jpg}"],
  },
};

export default config;
