import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { FIRMS, fillFirms } from "@/lib/samples/firms";

const HOME = "src/lib/samples/firms.ts";
/** Written by `pnpm samples:build`, so a rename reaches it by itself. */
const GENERATED = "scripts/samples/checksums.json";

test("names of firms are written in one place only", () => {
  // One word is enough to recognise most names; "Tin" alone is not, so short ones take two.
  const words = Object.values(FIRMS).flatMap(({ name, slug, code }) => {
    const [first, second] = name.replace(/^The /, "").split(" ") as [string, string];
    return [
      `\\b${first.length > 4 ? first : `${first} ${second}`}\\b`,
      ...(slug ? [`\\b${slug}\\b`] : []),
      ...(code ? [`\\b${code}[-/](?=\\w*\\d)`] : []),
    ];
  });
  const pattern = new RegExp(words.join("|"), "i");
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], {
    encoding: "utf8",
  })
    .split("\0")
    .filter((file) => /\.(tsx?|mjs|json|css|ya?ml|sql|md)$/.test(file) && existsSync(file))
    .filter((file) => file !== HOME && file !== GENERATED);
  const found = files.flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .flatMap((line, i) => (pattern.test(line) ? [`${file}:${i + 1} ${line.trim()}`] : [])),
  );
  expect(files.length).toBeGreaterThan(50);
  expect(found).toEqual([]);
});

test("a misspelt firm stops the build", () => {
  expect(fillFirms("{courier.code}-1")).toBe(`${FIRMS.courier.code}-1`);
  expect(() => fillFirms("{courrier.name}")).toThrow("No firm has {courrier.name}");
  expect(() => fillFirms("{packaging.code}")).toThrow("No firm has {packaging.code}");
});
