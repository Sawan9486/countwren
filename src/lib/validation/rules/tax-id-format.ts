import { checkTaxId } from "../tax-ids.ts";
import type { Rule } from "../types.ts";

export const taxIdFormat: Rule = (doc) => {
  const { tax_id: taxId, country } = doc.supplier;
  const parties = [{ field: "supplier.tax_id", who: "supplier's", taxId, country }];
  // The buyer's country isn't on the document, so only a GST buyer can be checked.
  if (country === "IN")
    parties.push({ field: "buyer.tax_id", who: "buyer's", taxId: doc.buyer.tax_id, country });
  return parties.flatMap((party) => {
    if (!party.taxId) return [];
    const check = checkTaxId(party.taxId, party.country);
    if (check.ok) return [];
    return [
      {
        code: "TAX_ID_FORMAT",
        severity: "warning",
        fields: [party.field],
        expected: check.example,
        found: party.taxId,
        message: `The ${party.who} tax ID ${party.taxId} doesn't look like a ${check.name}, such as ${check.example}.`,
      },
    ];
  });
};
