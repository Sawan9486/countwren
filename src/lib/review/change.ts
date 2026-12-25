import { and, eq, inArray } from "drizzle-orm";
import { clientFor, listClients } from "../clients";
import { getDb, type Transaction } from "../db";
import { auditEvents, documents, flags, lineItems, taxLines, workspaces } from "../db/schema";
import { saveChecks } from "../reading/checks";
import { move } from "../reading/move";
import { before } from "../reading/status";
import { documentColumns, rowsOf } from "../reading/values";
import { visibleTo, type Person } from "../people";
import type { Flag } from "../validation";
import { forChecks, loadDocument } from "./document";
import type { ShownFlag } from "./problems";
import { changesBetween, tidy, type Edit } from "./values";

type Doc = typeof documents.$inferSelect;
type No = { ok: false; http: number; code: string; message: string };
export type ChangeResult = No | { ok: true; status: Doc["status"]; flags: ShownFlag[] };

const no = (http: number, code: string, message: string): No => ({
  ok: false,
  http,
  code,
  message,
});
const NOT_HERE = no(404, "not_found", "This document isn't here.");

/** What a document is right now, for the sentence that says why something can't be done. */
const NOW: Record<Doc["status"], string> = {
  uploaded: "hasn't been read yet",
  extracting: "is being read",
  failed: "couldn't be read",
  needs_review: "is waiting to be checked",
  ready: "is approved already",
  exported: "has been exported",
  rejected: "was rejected",
};
const wrongStatus = (doc: Doc) =>
  no(409, "wrong_status", `This document ${NOW[doc.status]}. Reload the page to see it as it is.`);

/** Runs one change with the workspace locked, so that checks see every other document as it is. */
function change(
  who: Person,
  documentId: string,
  work: (tx: Transaction, doc: Doc, timezone: string) => Promise<ChangeResult>,
): Promise<ChangeResult> {
  return getDb().transaction(async (tx) => {
    const [workspace] = await tx
      .select({ timezone: workspaces.timezone })
      .from(workspaces)
      .where(eq(workspaces.id, who.workspace_id))
      .for("update");
    const doc = await tx.query.documents.findFirst({
      where: and(eq(documents.id, documentId), visibleTo(who)),
    });
    return doc && workspace ? work(tx, doc, workspace.timezone) : NOT_HERE;
  });
}

async function check(tx: Transaction, doc: Pick<Doc, "id">, timezone: string): Promise<Flag[]> {
  const loaded = (await loadDocument(tx, eq(documents.id, doc.id)))!;
  return saveChecks(tx, loaded.doc, forChecks(loaded), timezone);
}

/** Adds the number of the other document that a flag speaks of. */
async function shown(tx: Transaction, found: Flag[]): Promise<ShownFlag[]> {
  const ids = found.flatMap((flag) => flag.relatedDocumentId ?? []);
  const others =
    ids.length > 0
      ? await tx
          .select({ id: documents.id, ref: documents.ref })
          .from(documents)
          .where(inArray(documents.id, ids))
      : [];
  return found.map(({ relatedDocumentId, ...flag }) => ({
    ...flag,
    related: others.find((other) => other.id === relatedDocumentId) ?? null,
  }));
}

/** Documents that were flagged as a copy of this one may be fine now. */
async function checkCopies(tx: Transaction, doc: Doc, timezone: string) {
  const copies = await tx
    .selectDistinct({ id: documents.id })
    .from(flags)
    .innerJoin(documents, eq(documents.id, flags.document_id))
    .where(and(eq(flags.related_document_id, doc.id), eq(documents.status, "needs_review")));
  for (const { id } of copies) await check(tx, { id }, timezone);
}

/** Saves what a person changed, writes each change down and runs the checks again. */
export function editDocument(who: Person, documentId: string, edit: Edit): Promise<ChangeResult> {
  return change(who, documentId, async (tx, doc, timezone) => {
    // A document that couldn't be read can be filled in by hand.
    if (doc.status === "failed")
      await move(tx, doc.id, "failed", "needs_review", who.id, "By hand");
    else if (doc.status !== "needs_review") return wrongStatus(doc);

    const { values, reading } = (await loadDocument(tx, eq(documents.id, doc.id)))!;
    const next = { ...values, ...tidy(edit) };
    const changes = changesBetween(values, next);
    if (changes.length > 0) {
      await tx
        .update(documents)
        .set({
          ...documentColumns({ ...next, date_as_printed: doc.date_as_printed }),
          // What a person or a reading chose stays. A buyer typed in later can still find a client.
          client_id: doc.client_id ?? (await clientFor(tx, doc.workspace_id, next.buyer)),
        })
        .where(eq(documents.id, doc.id));
      if (edit.line_items) {
        await tx.delete(lineItems).where(eq(lineItems.document_id, doc.id));
        if (next.line_items.length > 0)
          await tx.insert(lineItems).values(rowsOf(doc.id, next.line_items));
      }
      if (edit.tax_lines) {
        await tx.delete(taxLines).where(eq(taxLines.document_id, doc.id));
        if (next.tax_lines.length > 0)
          await tx.insert(taxLines).values(rowsOf(doc.id, next.tax_lines));
      }
      await tx.insert(auditEvents).values(
        changes.map(({ field, from, to }) => ({
          document_id: doc.id,
          user_id: who.id,
          action: "edit" as const,
          field,
          old_value: from,
          new_value: to,
        })),
      );
    }
    if (!reading && !doc.extracted_at)
      await tx.update(documents).set({ extracted_at: new Date() }).where(eq(documents.id, doc.id));
    const found = await check(tx, doc, timezone);
    if (changes.some(({ field }) => field === "supplier.name" || field === "invoice_number"))
      await checkCopies(tx, doc, timezone);
    return { ok: true, status: "needs_review", flags: await shown(tx, found) };
  });
}

/** Says whose document this is, or that it is nobody's. */
export function chooseClient(who: Person, documentId: string, clientId: string | null) {
  return change(who, documentId, async (tx, doc) => {
    if (doc.status !== "needs_review") return wrongStatus(doc);
    const known = await listClients(tx, who.workspace_id);
    const chosen = known.find((client) => client.id === clientId);
    if (clientId && !chosen) return no(404, "not_found", "This client isn't here.");
    if (doc.client_id !== clientId) {
      await tx.update(documents).set({ client_id: clientId }).where(eq(documents.id, doc.id));
      await tx.insert(auditEvents).values({
        document_id: doc.id,
        user_id: who.id,
        action: "edit",
        field: "client",
        old_value: known.find((client) => client.id === doc.client_id)?.name ?? null,
        new_value: chosen?.name ?? null,
      });
    }
    return { ok: true, status: doc.status, flags: [] };
  });
}

/** With errors left, only a note lets a document through, and the note stays on it. */
export function approveDocument(who: Person, documentId: string, note?: string) {
  return change(who, documentId, async (tx, doc, timezone) => {
    if (doc.status !== "needs_review") return wrongStatus(doc);
    const found = await check(tx, doc, timezone);
    const errors = found.filter((flag) => flag.severity === "error").length;
    if (errors > 0 && !note)
      return no(
        409,
        "has_errors",
        `${errors === 1 ? "One check fails" : `${errors} checks fail`}. Fix it, or approve anyway with a note.`,
      );
    await move(tx, doc.id, "needs_review", "ready", who.id, errors > 0 ? note : null);
    await tx
      .update(documents)
      .set({
        approved_by: who.id,
        approved_at: new Date(),
        override_note: errors > 0 ? note : null,
      })
      .where(eq(documents.id, doc.id));
    await checkCopies(tx, doc, timezone);
    return { ok: true, status: "ready", flags: await shown(tx, found) };
  });
}

export function rejectDocument(
  who: Person,
  documentId: string,
  reason: NonNullable<Doc["reject_reason"]>,
  note?: string,
) {
  return change(who, documentId, async (tx, doc, timezone) => {
    if (doc.status !== "needs_review") return wrongStatus(doc);
    await move(tx, doc.id, "needs_review", "rejected", who.id, note);
    await tx.update(documents).set({ reject_reason: reason }).where(eq(documents.id, doc.id));
    await checkCopies(tx, doc, timezone);
    return { ok: true, status: "rejected", flags: [] };
  });
}

/** Back to the inbox, from approved, exported or rejected. */
export function reopenDocument(who: Person, documentId: string) {
  return change(who, documentId, async (tx, doc, timezone) => {
    if (doc.status === "failed" || !before("needs_review").includes(doc.status))
      return wrongStatus(doc);
    if (doc.status === "extracting") return wrongStatus(doc);
    await move(tx, doc.id, doc.status, "needs_review", who.id);
    await tx
      .update(documents)
      .set({
        approved_by: null,
        approved_at: null,
        exported_at: null,
        override_note: null,
        reject_reason: null,
      })
      .where(eq(documents.id, doc.id));
    const found = await check(tx, doc, timezone);
    await checkCopies(tx, doc, timezone);
    return { ok: true, status: "needs_review", flags: await shown(tx, found) };
  });
}
