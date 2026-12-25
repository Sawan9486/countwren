// Copies the hashes of rebuilt sample files into their pre-written results. Run it only after
// looking at the new files: a result must still say what its document shows.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

const folder = "fixtures/ai/extract";
const checksums = JSON.parse(readFileSync("scripts/samples/checksums.json", "utf8")) as Record<
  string,
  { path: string; sha256: string }
>;
let changed = 0;
for (const name of readdirSync(folder)) {
  const path = `${folder}/${name}`;
  const text = readFileSync(path, "utf8");
  const { sampleId, sha256 } = JSON.parse(text) as { sampleId: string; sha256: string };
  const file = checksums[sampleId];
  if (!file) throw new Error(`${name} is for ${sampleId}, which has no file`);
  if (file.sha256 === sha256) continue;
  writeFileSync(path, text.replace(sha256, file.sha256));
  console.log(`${name}: ${basename(file.path)} changed`);
  changed++;
}
console.log(
  changed === 0 ? "All hashes match." : `Updated ${changed}. Check them against the files.`,
);
