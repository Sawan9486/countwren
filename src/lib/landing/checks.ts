import type { FlagCode } from "../validation";

type Severity = "error" | "warning";

/** The 19 checks in plain words, for the landing page. A test holds them against the rules. */
export const CHECKS: { title: string; checks: [FlagCode, Severity, string, string][] }[] = [
  {
    title: "Sums",
    checks: [
      [
        "LINE_AMOUNT",
        "error",
        "Each line multiplies out",
        "3 x 19.00 is 57.00, the line says 75.00",
      ],
      [
        "LINES_SUBTOTAL",
        "error",
        "The lines add up to the subtotal",
        "Lines 1,007.00, subtotal 1,070.00",
      ],
      [
        "TAX_BREAKDOWN",
        "error",
        "Each tax is right for its rate",
        "VAT 20% on 447.00 is 89.40, not 98.40",
      ],
      ["TAX_TOTAL", "error", "The tax lines add up to the tax", "Tax lines 143.65, tax 134.65"],
      [
        "GRAND_TOTAL",
        "error",
        "Subtotal, tax and extras give the total",
        "They come to 535.84, the total says 553.84",
      ],
      ["AMOUNT_DUE", "error", "What is left to pay is right", "535.84 less 200.00 paid is 335.84"],
      [
        "GST_SPLIT",
        "warning",
        "Indian GST is split the right way",
        "CGST and SGST within a state, IGST between two",
      ],
      ["ROUNDING_LARGE", "warning", "Rounding is small", "A rounding of 4.60 on a bill"],
    ],
  },
  {
    title: "Dates",
    checks: [
      ["DATE_FUTURE", "error", "The date isn't in the future", "Dated next March"],
      [
        "DUE_BEFORE_ISSUE",
        "error",
        "It isn't due before it was written",
        "Due 4 Nov, written 18 Nov",
      ],
      [
        "DATE_AMBIGUOUS",
        "warning",
        "Day and month can't be mixed up",
        "04/11: 4 November or 11 April?",
      ],
      ["DATE_OLD", "warning", "The date isn't years ago", "Dated 2019"],
      ["DUE_FAR", "warning", "The due date is a likely one", "Due 400 days later"],
    ],
  },
  {
    title: "The document",
    checks: [
      ["DUPLICATE_NUMBER", "error", "It isn't here already", "Same supplier and number as D-0004"],
      ["NOT_AN_INVOICE", "error", "It is an invoice or a receipt", "A delivery note"],
      ["MISSING_REQUIRED", "error", "Nothing important is missing", "No invoice date"],
      ["EXTRACTION_INVALID", "error", "All of it could be read", "Part of the page is cut off"],
      ["LOW_CONFIDENCE", "warning", "The reading was sure", "A handwritten 8 that could be a 3"],
      [
        "TAX_ID_FORMAT",
        "warning",
        "Tax numbers have the right shape",
        "A UK VAT number with 7 digits",
      ],
    ],
  },
];

/**
 * The golden test's result, which this repository's tests work out again on every run. It is about
 * the checks, not about how well documents are read.
 */
export const RESULTS = {
  measured: "2026-12-25",
  documents: 19,
  pdfs: 15,
  photos: 4,
  withProblem: 6,
  problemsCaught: 6,
  clean: 13,
  cleanFlagged: 0,
};
