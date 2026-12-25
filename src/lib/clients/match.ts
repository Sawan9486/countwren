import { normaliseSupplier } from "../validation/normalise.ts";
import { cleanTaxId } from "../validation/tax-ids.ts";

export interface Client {
  id: string;
  name: string;
  country: string | null;
  tax_id: string | null;
  aliases: string[];
}

interface Buyer {
  name: string | null;
  tax_id: string | null;
}

/**
 * Whose document this is: by the buyer's tax number, then by name or a known short name. Null when
 * nobody fits or when two do, so that a person decides instead of a guess.
 */
export function matchClient(clients: readonly Client[], buyer: Buyer): string | null {
  const only = (found: Client[]) => (found.length === 1 ? found[0]!.id : null);

  const { tax_id } = buyer;
  const byTaxId = tax_id
    ? clients.filter(
        ({ tax_id: known, country }) =>
          known && cleanTaxId(known, country) === cleanTaxId(tax_id, country),
      )
    : [];
  if (byTaxId.length > 0) return only(byTaxId);

  const name = normaliseSupplier(buyer.name ?? "");
  if (!name) return null;
  return only(
    clients.filter((client) =>
      [client.name, ...client.aliases].some((known) => normaliseSupplier(known) === name),
    ),
  );
}
