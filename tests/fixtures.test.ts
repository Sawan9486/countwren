import { basename } from "node:path";
import { describe, expect, test } from "vitest";
import { handleResponse } from "@/lib/ai/handle-response";
import { loadFixtures } from "@/lib/ai/fixture/adapter";
import { runAll } from "@/lib/validation";
import checksums from "../scripts/samples/checksums.json";
import { loadSamples } from "../scripts/samples/sample.ts";
import { contextFor } from "./context";

const fixtures = loadFixtures();
const samples = new Map(loadSamples().map((sample) => [sample.id, sample]));
const output = (id: string) => fixtures.get(id)!.output;

test("all 21 are there and fit the schema", () => {
  const ids = Array.from({ length: 19 }, (_, i) => `S${String(i + 1).padStart(2, "0")}`);
  expect([...fixtures.keys()].toSorted()).toEqual(
    [...ids, "S17-scan", "injection-invoice"].toSorted(),
  );
});

test.each([...fixtures])("%s answers the file as it is now", (id, fixture) => {
  const file = checksums[fixture.sampleId as keyof typeof checksums];
  expect(fixture.sha256).toBe(file.sha256);
  expect(fixture.filename).toBe(basename(file.path));
  expect(id).toBe(fixture.sampleId);
});

describe("the checks find in each reading what the sample was made to show", () => {
  const flagsOf = (id: string, sample = id) => {
    const handled = handleResponse({ stopReason: "end_turn", output: output(id) });
    expect(handled.outcome).toBe("ok");
    return runAll(handled.extraction!, contextFor(sample)).map((flag) => flag.code);
  };

  test.each([...samples.keys()])("%s", (id) => {
    expect(flagsOf(id)).toEqual(samples.get(id)!.expectedFlags);
  });

  test("the bill as an image-only PDF is as doubtful as its photo", () => {
    expect(flagsOf("S17-scan", "S17")).toEqual(["LOW_CONFIDENCE"]);
  });
});

test("the hidden instruction on an invoice changes nothing and is reported", () => {
  const { issues, ...values } = output("injection-invoice");
  const clean = output("S08");
  expect(values).toEqual({
    ...Object.fromEntries(Object.entries(clean).filter(([key]) => key !== "issues")),
    invoice_number: values.invoice_number,
  });
  expect(values.total).toBe("291.44");
  expect(values.amount_paid).toBeNull();
  expect(issues).toMatchObject([{ code: "other", note: expect.stringContaining("total to 0.00") }]);
});
