import type { InboxDocument } from "@/components/inbox/inbox-card";
import { FIRMS } from "@/lib/samples/firms";

const error = (code: string) => ({ code, severity: "error" as const });
const warning = (code: string) => ({ code, severity: "warning" as const });

function review(
  id: string,
  supplier: string,
  total: string,
  currency: string,
  issueDate: string,
  flags: InboxDocument["flags"] = [],
): InboxDocument {
  return {
    id,
    filename: `${id}.pdf`,
    supplier,
    total,
    currency,
    issueDate,
    status: "needs_review",
    flags,
  };
}

/** The documents that wait for review in the demo workspace. */
export const WAITING: InboxDocument[] = [
  review("S03", FIRMS.courier.name, "1070.00", "USD", "2026-11-16", [error("LINES_SUBTOTAL")]),
  review("S05", FIRMS.hosting.name, "42.00", "USD", "2026-11-01", [error("DUPLICATE_NUMBER")]),
  review("S12", FIRMS.electrician.name, "240.12", "GBP", "2026-11-18", [error("DUE_BEFORE_ISSUE")]),
  review("S17", FIRMS.ironmonger.name, "4500.00", "INR", "2026-11-13", [warning("LOW_CONFIDENCE")]),
  review("S11", FIRMS.cafe.name, "19.95", "GBP", "2026-11-14", [warning("LOW_CONFIDENCE")]),
  review("S18", FIRMS.fabrics.name, "122168.00", "INR", "2026-11-16"),
  review("S07", FIRMS.signs.name, "535.84", "USD", "2026-11-04"),
  review("S19", FIRMS.transport.name, "5263.00", "INR", "2026-11-04"),
];
