import { and, asc, eq, inArray, type SQL } from "drizzle-orm";
import { listClients } from "../clients";
import { getDb, type Database, type Transaction } from "../db";
import { auditEvents, documents, extractions, lineItems, taxLines, workspaces } from "../db/schema";
import { visibleTo, type Person } from "../people";
import type { CheckedDocument, FlagCode } from "../validation";
import { todayIn } from "../validation/dates";
import type { ShownFlag } from "./problems";
import { afterEdits, plain, TYPED_BY_HAND, type Values } from "./values";

export async function loadDocument(db: Database | Transaction, which: SQL) {
  const doc = await db.query.documents.findFirst({
    where: which,
    with: { flags: { orderBy: (flag, { asc }) => asc(flag.position) } },
  });
  if (!doc) return null;
  // Not through `with`: that carries amounts as JSON numbers, and money must never be one.
  const lines = await db
    .select()
    .from(lineItems)
    .where(eq(lineItems.document_id, doc.id))
    .orderBy(asc(lineItems.position));
  const taxes = await db
    .select()
    .from(taxLines)
    .where(eq(taxLines.document_id, doc.id))
    .orderBy(asc(taxLines.position));
  const reading = doc.current_extraction_id
    ? await db.query.extractions.findFirst({
        where: eq(extractions.id, doc.current_extraction_id),
      })
    : undefined;
  const edits = await db
    .selectDistinct({ field: auditEvents.field })
    .from(auditEvents)
    .where(and(eq(auditEvents.document_id, doc.id), eq(auditEvents.action, "edit")));
  const edited = edits.flatMap(({ field }) => (field && field !== "client" ? field : []));

  const values: Values = {
    document_type: doc.document_type ?? "invoice",
    supplier: {
      name: doc.supplier_name,
      address: doc.supplier_address,
      tax_id: doc.supplier_tax_id,
      country: doc.supplier_country,
    },
    buyer: { name: doc.buyer_name, tax_id: doc.buyer_tax_id },
    invoice_number: doc.invoice_number,
    issue_date: doc.issue_date,
    due_date: doc.due_date,
    currency: doc.currency,
    amounts_include_tax: doc.amounts_include_tax,
    line_items: lines.map((line) => ({
      description: line.description,
      code: line.code,
      quantity: plain(line.quantity, 0),
      unit_price: plain(line.unit_price, 2),
      tax_rate: plain(line.tax_rate, 0),
      amount: line.amount,
    })),
    tax_lines: taxes.map((line) => ({
      label: line.label,
      rate: plain(line.rate, 0),
      taxable_amount: line.taxable_amount,
      amount: line.amount,
    })),
    subtotal: doc.subtotal,
    discount_total: doc.discount_total,
    shipping_total: doc.shipping_total,
    tax_total: doc.tax_total,
    rounding_adjustment: doc.rounding_adjustment,
    total: doc.total,
    amount_paid: doc.amount_paid,
    amount_due: doc.amount_due,
    payment_terms: doc.payment_terms,
  };
  const read = {
    confidence: reading?.confidence ?? TYPED_BY_HAND.confidence,
    issues: reading?.issues ?? TYPED_BY_HAND.issues,
  };
  return { doc, values, reading, read, edited };
}

export type Loaded = NonNullable<Awaited<ReturnType<typeof loadDocument>>>;

/** The document as the checks see it. */
export const forChecks = ({ doc, values, reading, read, edited }: Loaded): CheckedDocument => ({
  ...values,
  date_as_printed: doc.date_as_printed,
  ...afterEdits(read, edited),
  extraction_invalid: reading?.outcome === "invalid",
});

/** Everything the review screen needs, as plain data. */
export async function reviewDocument(person: Person, id: string) {
  const db = getDb();
  const loaded = await loadDocument(db, and(eq(documents.id, id), visibleTo(person))!);
  if (!loaded) return null;
  const { doc, values, reading, read, edited } = loaded;
  const ids = doc.flags.flatMap((flag) => flag.related_document_id ?? []);
  const others =
    ids.length > 0
      ? await db.query.documents.findMany({
          columns: { id: true, ref: true },
          where: and(inArray(documents.id, ids), visibleTo(person)),
        })
      : [];
  const workspace = await db.query.workspaces.findFirst({
    where: eq(workspaces.id, person.workspace_id),
  });
  return {
    id: doc.id,
    ref: doc.ref,
    status: doc.status,
    clientId: doc.client_id,
    clients: (await listClients(db, person.workspace_id)).map(({ id, name }) => ({ id, name })),
    filename: doc.filename,
    mime: doc.mime,
    pageCount: doc.page_count,
    sampleId: doc.sample_id,
    stored: doc.storage === "blob",
    extracted: doc.extracted_at !== null,
    /** Changes whenever a new reading arrives. */
    version: `${doc.status} ${doc.extracted_at?.getTime() ?? 0}`,
    today: todayIn(workspace!.timezone),
    values,
    datePrinted: doc.date_as_printed,
    ...read,
    invalid: reading?.outcome === "invalid",
    edited,
    flags: doc.flags.map((flag): ShownFlag => ({
      code: flag.code as FlagCode,
      severity: flag.severity,
      fields: flag.fields,
      expected: flag.expected,
      found: flag.found,
      message: flag.message,
      related: others.find((other) => other.id === flag.related_document_id) ?? null,
    })),
    approvedAt: doc.approved_at?.toISOString() ?? null,
    overrideNote: doc.override_note,
    rejectReason: doc.reject_reason,
    reading: reading
      ? {
          mode: reading.ai_mode,
          durationMs: reading.duration_ms,
          costUsd: reading.cost_usd,
          estLiveCostUsd: reading.est_live_cost_usd,
        }
      : null,
  };
}

export type ReviewDocument = NonNullable<Awaited<ReturnType<typeof reviewDocument>>>;
