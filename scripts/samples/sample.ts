import { readFileSync, readdirSync } from "node:fs";
import { z } from "zod";
import { Extraction } from "../../src/lib/ai/extraction-schema.ts";
import { FIRMS, fillFirms, type FirmKey } from "../../src/lib/samples/firms.ts";

export const LAYOUTS = [
  "classic-table",
  "modern-minimal",
  "statement",
  "saas",
  "thermal-receipt",
  "gst-tax-invoice",
  "handwritten-bill",
  "delivery-note",
] as const;

/** Ground truth for one sample: what is printed on it, and what the checks must say about it. */
export const Sample = z.strictObject({
  id: z.string().regex(/^S\d\d$/),
  filename: z.string().regex(/^S\d\d-[\w-]+\.(pdf|jpg)$/),
  /** The supplier, as a key of FIRMS. Names in the data are written "{courier.name}". */
  firm: z.enum(Object.keys(FIRMS) as FirmKey[]),
  layout: z.enum(LAYOUTS),
  expectedFlags: z.array(z.string()),
  /** Text on the page that isn't part of the extracted data. */
  render: z.record(z.string(), z.string()),
  extraction: Extraction,
});
export type Sample = z.infer<typeof Sample>;

/** From the project's folder, because the online app's daily reset reads them there too. */
const DATA = "scripts/samples/data";

export function loadSamples(): Sample[] {
  return readdirSync(/* turbopackIgnore: true */ DATA)
    .filter((name) => /^S\d\d\.json$/.test(name))
    .sort()
    .map((name) =>
      Sample.parse(
        JSON.parse(fillFirms(readFileSync(/* turbopackIgnore: true */ `${DATA}/${name}`, "utf8"))),
      ),
    );
}
