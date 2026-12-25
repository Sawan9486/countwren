import { z } from "zod";
import { Extraction } from "../extraction-schema.ts";

const count = z.number().int().min(0);

/** A result written in advance by reading one sample. The usage is an estimate for a live read. */
export const ExtractionFixture = z.strictObject({
  sampleId: z.string(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  filename: z.string(),
  effort: z.literal("medium"),
  model: z.string(),
  stopReason: z.string(),
  durationMs: count,
  usage: z.strictObject({
    input_tokens: count,
    output_tokens: count,
    cache_read_input_tokens: count,
    cache_creation_input_tokens: count,
  }),
  output: Extraction,
});
export type ExtractionFixture = z.infer<typeof ExtractionFixture>;
