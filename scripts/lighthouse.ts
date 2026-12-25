// pnpm lighthouse <base url> : runs Lighthouse for phones on the public pages and fails under the
// limits. Lighthouse is fetched for the run, at one fixed version, and isn't part of the project.
import { spawnSync } from "node:child_process";
import { chromium } from "@playwright/test";

const LIMITS = { performance: 90, accessibility: 95, "best-practices": 95, seo: 95 };
const [base = "http://localhost:3200"] = process.argv.slice(2);
let failed = false;

interface Report {
  categories: Record<string, { score: number | null }>;
  audits: Record<string, { displayValue?: string }>;
}

function measure(url: string): Report {
  const run = spawnSync(
    "npx",
    [
      "--yes",
      "lighthouse@12.8.2",
      url,
      "--quiet",
      "--output=json",
      `--only-categories=${Object.keys(LIMITS).join(",")}`,
      "--chrome-flags=--headless=new --no-sandbox",
    ],
    {
      encoding: "utf8",
      maxBuffer: 1 << 28,
      env: { ...process.env, CHROME_PATH: chromium.executablePath() },
    },
  );
  if (run.status !== 0) throw new Error(run.stderr);
  return JSON.parse(run.stdout) as Report;
}

for (const page of ["/", "/login"]) {
  // The middle of three, because a busy machine makes a single run jump.
  const runs = [0, 1, 2]
    .map(() => measure(base + page))
    .sort((a, b) => a.categories.performance!.score! - b.categories.performance!.score!);
  const { categories, audits } = runs[1]!;
  const scores = Object.entries(LIMITS).map(([name, limit]) => {
    const score = Math.round((categories[name]?.score ?? 0) * 100);
    if (score < limit) failed = true;
    return `${name} ${score}${score < limit ? ` (needs ${limit})` : ""}`;
  });
  console.log(
    `${page}: ${scores.join(", ")}; largest paint ${audits["largest-contentful-paint"]?.displayValue}, layout shift ${audits["cumulative-layout-shift"]?.displayValue}`,
  );
}
process.exit(failed ? 1 : 0);
