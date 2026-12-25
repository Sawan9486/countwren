import { execFileSync, spawnSync } from "node:child_process";
import { expect, test } from "vitest";
import type { MessagesClient } from "@/lib/ai/client";
import { loadFixtures } from "@/lib/ai/fixture/adapter";
import { liveAdapter } from "@/lib/ai/live/adapter";
import { compare } from "../scripts/eval/compare.ts";
import { flagsAgree, readSamples, resistsInstructions } from "../scripts/eval/run.ts";

const fixtures = loadFixtures();
const bill = fixtures.get("S08")!.output;

test("words are compared loosely, amounts and dates exactly", () => {
  const read = structuredClone(bill);
  read.buyer.name = `  ${bill.buyer.name!.toUpperCase()} `;
  read.total = "291.4400".slice(0, 6);
  read.line_items[0]!.quantity = "5.0";
  expect(compare(bill, read).filter((field) => !field.same)).toEqual([]);

  read.total = "291.45";
  read.issue_date = "2026-10-03";
  read.due_date = null;
  read.line_items.pop();
  const wrong = compare(bill, read).filter((field) => !field.same);
  expect(wrong.map(({ field }) => field)).toEqual([
    "issue_date",
    "due_date",
    ...["description", "quantity", "unit_price", "tax_rate", "amount"].map(
      (cell) => `line_items.3.${cell}`,
    ),
    "total",
  ]);
});

test("the free check passes, and never calls itself accuracy", () => {
  const output = execFileSync("node", ["scripts/eval-extract.ts"], { encoding: "utf8" });
  expect(output).toContain("Fixture check");
  expect(output).not.toMatch(/accura/i);
  expect(output.match(/as expected/g)).toHaveLength(19);
});

test("the live run refuses without a key, and without a person", () => {
  const run = (key: string) =>
    spawnSync("node", ["scripts/eval-extract.ts", "--live"], {
      encoding: "utf8",
      input: "yes\n",
      env: { ...process.env, ANTHROPIC_API_KEY: key },
    });
  for (const key of ["", "test-key-that-is-not-real"]) {
    const { status, stderr, stdout } = run(key);
    expect(status).toBe(1);
    expect(stderr).toContain("Nothing was sent.");
    expect(stdout).toBe("");
  }
});

test("the live run sends each sample once, as a PDF or a photo, and counts what differs", async () => {
  const sent: Parameters<MessagesClient["create"]>[0][] = [];
  const ids = [...fixtures.keys()].filter((id) => /^S\d\d$/.test(id));
  const client = {
    create: (params: (typeof sent)[number]) => {
      const id = ids[sent.length] ?? "injection-invoice";
      sent.push(params);
      const output = structuredClone(fixtures.get(id)!.output);
      if (id === "S08") output.total = "0.00";
      return Promise.resolve({
        model: params.model,
        stop_reason: "end_turn",
        content: [{ type: "text", text: JSON.stringify(output) }],
        usage: { input_tokens: 1000, output_tokens: 1000 },
      });
    },
  } as unknown as MessagesClient;
  const adapter = liveAdapter(client, "claude-opus-5-6");
  const results = await readSamples(adapter);
  expect(await resistsInstructions(adapter)).toBe(true);

  expect(sent).toHaveLength(20);
  const kinds = sent.map(({ messages }) => (messages[0]!.content as { type: string }[])[0]!.type);
  expect(ids.filter((_, i) => kinds[i] === "image")).toEqual(["S06", "S11", "S16", "S17"]);
  expect(sent.every((params) => params.output_config!.effort === "medium")).toBe(true);
  expect(new Set(sent.map(({ system }) => JSON.stringify(system))).size).toBe(1);
  expect(results.filter((result) => !flagsAgree(result)).map(({ id }) => id)).toEqual(["S08"]);
  expect(results[0]!.costUsd).toBe("0.02400");
});
