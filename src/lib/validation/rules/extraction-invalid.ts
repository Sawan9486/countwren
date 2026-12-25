import type { Rule } from "../types.ts";

export const extractionInvalid: Rule = (doc) =>
  doc.extraction_invalid
    ? [
        {
          code: "EXTRACTION_INVALID",
          severity: "error",
          fields: [],
          expected: null,
          found: null,
          message: "Part of this document couldn't be read. Check every field against it.",
        },
      ]
    : [];
