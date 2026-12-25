import { dec, within } from "../maths.ts";
import { gstState } from "../tax-ids.ts";
import { TOLERANCE } from "../tolerances.ts";
import type { CheckedDocument, Flag, Rule } from "../types.ts";

type TaxLine = CheckedDocument["tax_lines"][number];

/**
 * India: a sale within one state has CGST and SGST in equal halves; a sale between states has IGST.
 * The state is the first two digits of each GSTIN.
 */
export const gstSplit: Rule = (doc) => {
  const seller = gstState(doc.supplier.tax_id);
  const buyer = gstState(doc.buyer.tax_id);
  const lines = doc.tax_lines.filter((line) => /\b[CSI]GST\b|\bUTGST\b/i.test(line.label));
  if (!seller || !buyer || lines.length === 0) return [];

  const of = (kind: RegExp) => lines.filter((line) => kind.test(line.label));
  const central = of(/\bCGST\b/i);
  const state = of(/\b(SGST|UTGST)\b/i);
  const integrated = of(/\bIGST\b/i);
  const flag = (expected: string, found: string, message: string): Flag[] => [
    { code: "GST_SPLIT", severity: "warning", fields: ["tax_lines"], expected, found, message },
  ];

  if (seller !== buyer) {
    if (central.length === 0 && state.length === 0) return [];
    return flag(
      "IGST",
      "CGST and SGST",
      `The seller is in state ${seller} and the buyer in state ${buyer}, so the tax should be IGST, not CGST and SGST.`,
    );
  }
  if (integrated.length > 0)
    return flag(
      "CGST and SGST",
      "IGST",
      `The seller and buyer are both in state ${seller}, so the tax should be CGST and SGST, not IGST.`,
    );
  if (!halvesMatch(central, state))
    return flag(
      "equal halves",
      "unequal halves",
      "CGST and SGST should be equal halves, with the same rate and amount.",
    );
  return [];
};

/** Every CGST line has its own SGST line with the same rate and amount. */
function halvesMatch(central: TaxLine[], state: TaxLine[]): boolean {
  if (central.length !== state.length) return false;
  const left = [...state];
  return central.every((c) => {
    const i = left.findIndex(
      (s) => same(c.rate, s.rate, "0") && same(c.amount, s.amount, TOLERANCE.amount),
    );
    if (i >= 0) left.splice(i, 1);
    return i >= 0;
  });
}

function same(a: string | null, b: string | null, tolerance: string): boolean {
  return a === null || b === null ? a === b : within(dec(a), dec(b), tolerance);
}
