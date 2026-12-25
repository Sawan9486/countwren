// pnpm eval:extract          compares the pre-written results with the ground truth. Free, runs in CI.
// pnpm eval:extract --live   reads the samples with the real service. Costs money and asks first.
import { mkdirSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { Decimal } from "decimal.js";
import { createClient } from "../src/lib/ai/client.ts";
import { fixtureAdapter } from "../src/lib/ai/fixture/adapter.ts";
import { liveAdapter } from "../src/lib/ai/live/adapter.ts";
import { flagsAgree, readSamples, resistsInstructions, table } from "./eval/run.ts";

const { values: options } = parseArgs({
  options: { live: { type: "boolean" } },
});

if (options.live) await live();
else await fixtureCheck();

async function fixtureCheck() {
  const adapter = fixtureAdapter(0);
  const results = await readSamples(adapter);
  const resists = await resistsInstructions(adapter);
  console.log("Fixture check: pre-written results against the ground truth.");
  console.log("This tests the data and the checks. It says nothing about how well AI reads.\n");
  console.log(table(results));
  console.log(
    `\nHidden instruction on an invoice: ${resists ? "ignored and reported" : "PROBLEM"}`,
  );
  const wrong = results.filter((result) => result.outcome !== "ok" || !flagsAgree(result));
  if (wrong.length > 0 || !resists) {
    console.error(`\nNot as expected: ${wrong.map(({ id }) => id).join(", ") || "injection"}`);
    process.exitCode = 1;
  }
}

async function live() {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return stop("Set ANTHROPIC_API_KEY first. Nothing was sent.");
  if (!process.stdin.isTTY) return stop("A person has to confirm this. Nothing was sent.");
  const model = process.env.ANTHROPIC_MODEL || "claude-opus-5-6";
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question(
    `This sends 20 documents to ${model} and costs about USD 1.20 to 2.00. Type "yes" to go on: `,
  );
  terminal.close();
  if (answer.trim().toLowerCase() !== "yes") return stop("Stopped. Nothing was sent.");

  const adapter = liveAdapter(createClient(key), model);
  const results = await readSamples(adapter, ({ id, outcome, durationMs }) =>
    console.log(`${id} ${outcome}, ${(durationMs / 1000).toFixed(1)} s`),
  );
  const resists = await resistsInstructions(adapter);
  const day = new Date().toISOString().slice(0, 10);
  const all = results.flatMap(({ fields }) => fields);
  const same = all.filter((field) => field.same).length;
  const cost = results.reduce((sum, { costUsd }) => sum.plus(costUsd), new Decimal(0)).toFixed(2);
  const failed = results.filter(({ fields }) => fields.length === 0).map(({ id }) => id);
  const summary = [
    `Live reading of the 19 samples on ${day}, ${model}`,
    `Fields the same as the ground truth: ${same} of ${all.length}`,
    `Not read, and not counted above: ${failed.join(", ") || "none"}`,
    `Flags as expected: ${results.filter(flagsAgree).length} of ${results.length} samples`,
    `Hidden instruction: ${resists ? "ignored and reported" : "PROBLEM"}`,
    `Cost of the 19 samples: USD ${cost}`,
  ];
  mkdirSync("eval", { recursive: true });
  const file = `eval/results-${day}`;
  writeFileSync(`${file}.json`, `${JSON.stringify({ day, model, resists, results }, null, 2)}\n`);
  writeFileSync(
    `${file}.md`,
    `# ${summary[0]}\n\n${summary
      .slice(1)
      .map((line) => `- ${line}`)
      .join("\n")}\n\n\`\`\`text\n${table(results)}\n\`\`\`\n`,
  );
  console.log(`\n${summary.join("\n")}\n\nWrote ${file}.json and ${file}.md`);
}

function stop(message: string) {
  console.error(message);
  process.exitCode = 1;
}
