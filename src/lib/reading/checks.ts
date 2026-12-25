import { and, asc, eq, inArray, ne } from "drizzle-orm";
import type { Transaction } from "../db";
import { documents, flags } from "../db/schema";
import { formatShortDate } from "../format/dates";
import { visibleBeside } from "../people";
import { runAll, type CheckedDocument, type Flag } from "../validation";
import { todayIn } from "../validation/dates";
import { normaliseInvoiceNumber, normaliseSupplier } from "../validation/normalise";

/**
 * Runs every check on a document's values and saves what they find in place of what was there.
 * The caller holds a lock on the workspace, so two copies read at once still find each other.
 */
export async function saveChecks(
  tx: Transaction,
  doc: Pick<typeof documents.$inferSelect, "id" | "workspace_id" | "private_to">,
  values: CheckedDocument,
  timezone: string,
): Promise<Flag[]> {
  const match = await sameNumber(tx, doc, values);
  const found = runAll(values, { today: todayIn(timezone), findDuplicate: () => match });
  await tx.delete(flags).where(eq(flags.document_id, doc.id));
  if (found.length > 0)
    await tx.insert(flags).values(
      found.map(({ relatedDocumentId, ...flag }, i) => ({
        document_id: doc.id,
        position: i + 1,
        ...flag,
        related_document_id: relatedDocumentId ?? null,
      })),
    );
  const counted = (severity: Flag["severity"]) =>
    found.filter((flag) => flag.severity === severity).length;
  await tx
    .update(documents)
    .set({ error_count: counted("error"), warning_count: counted("warning") })
    .where(eq(documents.id, doc.id));
  return found;
}

/** The first other document of the workspace with this supplier and number. */
async function sameNumber(
  tx: Transaction,
  doc: Pick<typeof documents.$inferSelect, "id" | "workspace_id" | "private_to">,
  { supplier, invoice_number }: CheckedDocument,
) {
  if (supplier.name === null || invoice_number === null) return null;
  const [match] = await tx
    .select({
      id: documents.id,
      ref: documents.ref,
      status: documents.status,
      approved_at: documents.approved_at,
    })
    .from(documents)
    .where(
      and(
        visibleBeside(doc),
        ne(documents.id, doc.id),
        eq(documents.supplier_name_norm, normaliseSupplier(supplier.name)),
        eq(documents.invoice_number_norm, normaliseInvoiceNumber(invoice_number)),
        inArray(documents.status, ["needs_review", "ready", "exported"]),
      ),
    )
    .orderBy(asc(documents.uploaded_at))
    .limit(1);
  if (!match) return null;
  const { id, ref, approved_at } = match;
  return {
    id,
    ref,
    state: approved_at
      ? `approved on ${formatShortDate(approved_at.toISOString())}`
      : "waiting for review",
  };
}
