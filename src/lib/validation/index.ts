import { amountDue } from "./rules/amount-due.ts";
import { dateAmbiguous } from "./rules/date-ambiguous.ts";
import { dateFuture } from "./rules/date-future.ts";
import { dateOld } from "./rules/date-old.ts";
import { dueBeforeIssue } from "./rules/due-before-issue.ts";
import { dueFar } from "./rules/due-far.ts";
import { duplicateNumber } from "./rules/duplicate-number.ts";
import { extractionInvalid } from "./rules/extraction-invalid.ts";
import { lowConfidence } from "./rules/low-confidence.ts";
import { missingRequired } from "./rules/missing-required.ts";
import { notAnInvoice } from "./rules/not-an-invoice.ts";
import { taxIdFormat } from "./rules/tax-id-format.ts";
import { grandTotal } from "./rules/grand-total.ts";
import { gstSplit } from "./rules/gst-split.ts";
import { lineAmount } from "./rules/line-amount.ts";
import { linesSubtotal } from "./rules/lines-subtotal.ts";
import { roundingLarge } from "./rules/rounding-large.ts";
import { taxBreakdown } from "./rules/tax-breakdown.ts";
import { taxTotal } from "./rules/tax-total.ts";
import type { CheckContext, CheckedDocument, Flag, FlagCode, Rule } from "./types.ts";

export type { CheckContext, CheckedDocument, Flag, FlagCode } from "./types.ts";

/** In the order a person should see them: what the document is, its sums, its dates, the rest. */
export const RULES: Record<FlagCode, Rule> = {
  NOT_AN_INVOICE: notAnInvoice,
  EXTRACTION_INVALID: extractionInvalid,
  DUPLICATE_NUMBER: duplicateNumber,
  MISSING_REQUIRED: missingRequired,
  LINE_AMOUNT: lineAmount,
  LINES_SUBTOTAL: linesSubtotal,
  TAX_BREAKDOWN: taxBreakdown,
  TAX_TOTAL: taxTotal,
  GRAND_TOTAL: grandTotal,
  AMOUNT_DUE: amountDue,
  DUE_BEFORE_ISSUE: dueBeforeIssue,
  DATE_FUTURE: dateFuture,
  DATE_AMBIGUOUS: dateAmbiguous,
  DATE_OLD: dateOld,
  DUE_FAR: dueFar,
  GST_SPLIT: gstSplit,
  ROUNDING_LARGE: roundingLarge,
  LOW_CONFIDENCE: lowConfidence,
  TAX_ID_FORMAT: taxIdFormat,
};

/** Every check on one document. Errors first, then warnings. */
export function runAll(doc: CheckedDocument, context: CheckContext): Flag[] {
  const flags = Object.values(RULES).flatMap((rule) => rule(doc, context));
  return [
    ...flags.filter((flag) => flag.severity === "error"),
    ...flags.filter((flag) => flag.severity === "warning"),
  ];
}
