import { describe, expect, test } from "vitest";
import { runAll } from "@/lib/validation";
import { loadSamples } from "../scripts/samples/sample.ts";
import { contextFor } from "./context";

const samples = loadSamples();

test("there are 19 samples", () => {
  expect(samples.map(({ id }) => id)).toEqual(
    Array.from({ length: 19 }, (_, i) => `S${String(i + 1).padStart(2, "0")}`),
  );
});

describe("the checks say exactly what each sample was made to show", () => {
  test.each(samples)("$id: $expectedFlags", ({ id, extraction, expectedFlags }) => {
    expect(runAll(extraction, contextFor(id)).map((flag) => flag.code)).toEqual(expectedFlags);
  });
});

test("S03 is caught with its real numbers", () => {
  const s03 = samples.find(({ id }) => id === "S03")!;
  expect(runAll(s03.extraction, contextFor("S03"))[0]).toMatchObject({
    severity: "error",
    expected: "1007.00",
    found: "1070.00",
    message: "Sum of lines 1,007.00. Printed subtotal 1,070.00. Difference 63.00.",
  });
});

test("S05 points at S04", () => {
  const s05 = samples.find(({ id }) => id === "S05")!;
  expect(runAll(s05.extraction, contextFor("S05"))[0]!.relatedDocumentId).toBe("S04");
});
