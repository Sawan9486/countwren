import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { CHECKS, RESULTS } from "@/lib/landing/checks";
import { FLAG_CODES } from "@/lib/validation/types";
import { runAll } from "@/lib/validation";
import { loadSamples } from "../scripts/samples/sample.ts";
import { contextFor } from "./context";

const listed = CHECKS.flatMap(({ checks }) => checks);

test("the landing page lists every check once, as strict as it really is", () => {
  expect(listed.map(([code]) => code).toSorted()).toEqual([...FLAG_CODES].toSorted());
  for (const [code, severity] of listed) {
    const file = code.toLowerCase().replaceAll("_", "-");
    const rule = readFileSync(`src/lib/validation/rules/${file}.ts`, "utf8");
    expect(/severity: "(\w+)"/.exec(rule)![1], code).toBe(severity);
  }
});

test("the results on the landing page are the ones the checks give today", () => {
  const samples = loadSamples();
  const flagged = (id: string) => {
    const { extraction } = samples.find((sample) => sample.id === id)!;
    return runAll(extraction, contextFor(id)).length > 0;
  };
  const withProblem = samples.filter((sample) => sample.expectedFlags.length > 0);
  const clean = samples.filter((sample) => sample.expectedFlags.length === 0);
  const { measured: _measured, ...results } = RESULTS;
  expect(_measured).toMatch(/^\d{4}-\d\d-\d\d$/);
  expect(results).toEqual({
    documents: samples.length,
    pdfs: samples.filter(({ filename }) => filename.endsWith(".pdf")).length,
    photos: samples.filter(({ filename }) => filename.endsWith(".jpg")).length,
    withProblem: withProblem.length,
    problemsCaught: withProblem.filter(({ id }) => flagged(id)).length,
    clean: clean.length,
    cleanFlagged: clean.filter(({ id }) => flagged(id)).length,
  });
});
