import type { CheckContext } from "@/lib/validation";
import { normaliseInvoiceNumber, normaliseSupplier } from "@/lib/validation/normalise";
import { loadSamples } from "../scripts/samples/sample.ts";

const samples = loadSamples();

/** The other samples, as if they were already in the workspace. S04 came in before its copy, S05. */
export function contextFor(id: string): CheckContext {
  return {
    today: "2026-11-24",
    findDuplicate: (supplier, number) => {
      const match = samples.find(
        ({ id: other, extraction: x }) =>
          other < id &&
          x.supplier.name !== null &&
          x.invoice_number !== null &&
          normaliseSupplier(x.supplier.name) === supplier &&
          normaliseInvoiceNumber(x.invoice_number) === number,
      );
      return match ? { id: match.id, ref: match.id, state: "approved on 18 Nov" } : null;
    },
  };
}
