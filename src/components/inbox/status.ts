import type { Tone } from "@/components/ui/badge";

export type DocumentStatus =
  "uploaded" | "extracting" | "failed" | "needs_review" | "ready" | "exported" | "rejected";

export interface FlagSummary {
  code: string;
  severity: "error" | "warning";
}

const DATE_CODES = new Set([
  "DATE_FUTURE",
  "DATE_OLD",
  "DUE_BEFORE_ISSUE",
  "DUE_FAR",
  "DATE_AMBIGUOUS",
]);
const SUM_CODES = new Set([
  "LINE_AMOUNT",
  "LINES_SUBTOTAL",
  "TAX_BREAKDOWN",
  "TAX_TOTAL",
  "GRAND_TOTAL",
  "AMOUNT_DUE",
]);

/** One plain status per document. While it waits for a person, the worst problem names it. */
export function statusBadge(
  status: DocumentStatus,
  flags: readonly FlagSummary[] = [],
): { tone: Tone; label: string } {
  switch (status) {
    case "uploaded":
      return { tone: "blue", label: "Waiting" };
    case "extracting":
      return { tone: "blue", label: "Reading…" };
    case "failed":
      return { tone: "error", label: "Couldn't read" };
    case "ready":
      return { tone: "success", label: "Ready" };
    case "exported":
      return { tone: "success", label: "Exported" };
    case "rejected":
      return { tone: "muted", label: "Rejected" };
    case "needs_review": {
      const errors = flags.filter((flag) => flag.severity === "error").map((flag) => flag.code);
      if (errors.includes("NOT_AN_INVOICE")) return { tone: "error", label: "Not an invoice" };
      if (errors.includes("DUPLICATE_NUMBER")) return { tone: "error", label: "Seen before" };
      if (errors.some((code) => SUM_CODES.has(code)))
        return { tone: "error", label: "Doesn't add up" };
      if (errors.some((code) => DATE_CODES.has(code)))
        return { tone: "error", label: "Check the date" };
      if (errors.length > 0) return { tone: "error", label: "Something's missing" };
      if (flags.some((flag) => DATE_CODES.has(flag.code)))
        return { tone: "warning", label: "Check the date" };
      if (flags.length > 0) return { tone: "warning", label: "Check the details" };
      return { tone: "success", label: "All checks pass" };
    }
  }
}
