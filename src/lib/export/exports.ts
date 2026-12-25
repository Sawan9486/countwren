import { and, asc, count, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, type Transaction } from "../db";
import {
  auditEvents,
  clients,
  documents,
  exportDocuments,
  exports_,
  flags,
  lineItems,
  taxLines,
  users,
  workspaces,
} from "../db/schema";
import { DocumentFilter } from "../history/filter";
import { matching } from "../history/query";
import { visibleTo, type Person } from "../people";
import { move } from "../reading/move";
import { DOCUMENT_COLUMNS, LINE_COLUMNS, linesOf, type ExportDocument } from "./columns";
import { toCsv } from "./csv";
import { ExportFormat, KEPT_DAYS, MAX_DOCUMENTS } from "./formats";
import { toXlsx } from "./xlsx";

export const ExportRequest = z
  .strictObject({
    format: ExportFormat,
    documentIds: z.array(z.uuid()).min(1).max(MAX_DOCUMENTS).optional(),
    filter: DocumentFilter.optional(),
    markExported: z.boolean(),
  })
  .refine((sent) => (sent.documentIds === undefined) !== (sent.filter === undefined), {
    message: "either documentIds or filter",
  });

/** Nothing leaves before a person has approved it. */
const APPROVED = inArray(documents.status, ["ready", "exported"]);

export type ExportResult =
  | { ok: false; http: number; code: string; message: string }
  | { ok: true; id: string; ref: string; count: number; leftOut: number };

const no = (http: number, code: string, message: string): ExportResult => ({
  ok: false,
  http,
  code,
  message,
});

/** Writes down which documents are in an export, and marks them as exported if that is wanted. */
export function createExport(
  who: Person,
  { format, documentIds, filter, markExported }: z.infer<typeof ExportRequest>,
): Promise<ExportResult> {
  return getDb().transaction(async (tx) => {
    // The same lock as every other change to a document, so none can change half way.
    await tx
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.id, who.workspace_id))
      .for("update");
    const wanted = documentIds
      ? and(visibleTo(who), inArray(documents.id, documentIds))
      : matching(who, filter ?? {});
    const [all] = await tx.select({ count: count() }).from(documents).where(wanted);
    const chosen = await tx
      .select({ id: documents.id, status: documents.status })
      .from(documents)
      .where(and(wanted, APPROVED))
      .limit(MAX_DOCUMENTS + 1);
    if (chosen.length === 0)
      return no(
        409,
        "none_approved",
        "None of these documents is approved yet. Approve them first, then export them.",
      );
    if (chosen.length > MAX_DOCUMENTS)
      return no(
        409,
        "too_many",
        `One export holds up to ${MAX_DOCUMENTS} documents. Narrow the filters and try again.`,
      );

    const [last] = await tx
      .select({ number: sql<number>`coalesce(max(substring(${exports_.ref} from 4)::int), 0)` })
      .from(exports_)
      .where(eq(exports_.workspace_id, who.workspace_id));
    const ref = `EX-${String(last!.number + 1).padStart(4, "0")}`;
    const [row] = await tx
      .insert(exports_)
      .values({
        workspace_id: who.workspace_id,
        ref,
        format,
        document_count: chosen.length,
        filter: filter ?? null,
        private_to: who.visit,
        created_by: who.id,
        expires_at: new Date(Date.now() + KEPT_DAYS * 86_400_000),
      })
      .returning({ id: exports_.id });
    await tx
      .insert(exportDocuments)
      .values(chosen.map(({ id }) => ({ export_id: row!.id, document_id: id })));
    await tx.insert(auditEvents).values(
      chosen.map(({ id }) => ({
        document_id: id,
        user_id: who.id,
        action: "export" as const,
        note: ref,
      })),
    );
    if (markExported) {
      const ready = chosen.filter(({ status }) => status === "ready").map(({ id }) => id);
      for (const id of ready) await move(tx, id, "ready", "exported", who.id, ref);
      if (ready.length > 0)
        await tx
          .update(documents)
          .set({ exported_at: new Date() })
          .where(inArray(documents.id, ready));
    }
    return {
      ok: true,
      id: row!.id,
      ref,
      count: chosen.length,
      leftOut: all!.count - chosen.length,
    };
  });
}

/** An export of the open demo is seen by the visitor who made it. The first two are everybody's. */
const exportsOf = (who: Person) =>
  and(
    eq(exports_.workspace_id, who.workspace_id),
    who.visit
      ? or(isNull(exports_.private_to), eq(exports_.private_to, who.visit))
      : isNull(exports_.private_to),
    gt(exports_.expires_at, new Date()),
  );

/** Past exports, newest first, with how many of their documents a new download would hold. */
export async function listExports(who: Person) {
  const still = getDb()
    .select({ count: count() })
    .from(exportDocuments)
    .innerJoin(documents, eq(documents.id, exportDocuments.document_id))
    .where(and(eq(exportDocuments.export_id, exports_.id), visibleTo(who), APPROVED));
  const rows = await getDb()
    .select({
      id: exports_.id,
      ref: exports_.ref,
      format: exports_.format,
      count: exports_.document_count,
      available: sql<number>`(${still})::int`,
      by: users.name,
      at: exports_.created_at,
      until: exports_.expires_at,
    })
    .from(exports_)
    .leftJoin(users, eq(users.id, exports_.created_by))
    .where(exportsOf(who))
    .orderBy(desc(exports_.created_at), desc(exports_.ref))
    .limit(100);
  return rows.map(({ at, until, ...row }) => ({
    ...row,
    at: at.toISOString(),
    until: until.toISOString(),
  }));
}

export type ExportRow = Awaited<ReturnType<typeof listExports>>[number];

/**
 * Makes the file of an export. Files aren't stored: a copy would outlive an upload that has to be
 * deleted after 24 hours. So a download holds what is approved now, with the values of now.
 */
export async function exportFile(who: Person, exportId: string) {
  return getDb().transaction(
    async (tx) => {
      const found = await tx.query.exports_.findFirst({
        where: and(eq(exports_.id, exportId), exportsOf(who)),
      });
      if (!found) return null;
      const rows = await loadForExport(tx, who, found.id);
      if (found.format === "xlsx")
        return {
          name: `countwren-${found.ref}.xlsx`,
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          bytes: await toXlsx(rows),
        };
      const text =
        found.format === "csv_documents"
          ? toCsv(DOCUMENT_COLUMNS, rows)
          : toCsv(LINE_COLUMNS, linesOf(rows));
      return {
        name: `countwren-${found.ref}-${found.format === "csv_documents" ? "documents" : "lines"}.csv`,
        type: "text/csv; charset=utf-8",
        bytes: new TextEncoder().encode(text),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

async function loadForExport(
  tx: Transaction,
  who: Person,
  exportId: string,
): Promise<ExportDocument[]> {
  const rows = await tx
    .select({ doc: documents, client: clients.name, approver: users.name })
    .from(exportDocuments)
    .innerJoin(documents, eq(documents.id, exportDocuments.document_id))
    .leftJoin(clients, eq(clients.id, documents.client_id))
    .leftJoin(users, eq(users.id, documents.approved_by))
    .where(and(eq(exportDocuments.export_id, exportId), visibleTo(who), APPROVED))
    .orderBy(asc(documents.ref));
  const ids = rows.map(({ doc }) => doc.id);
  if (ids.length === 0) return [];
  // Plain selects, because amounts must arrive as text.
  const lines = await tx
    .select()
    .from(lineItems)
    .where(inArray(lineItems.document_id, ids))
    .orderBy(asc(lineItems.position));
  const taxes = await tx
    .select()
    .from(taxLines)
    .where(inArray(taxLines.document_id, ids))
    .orderBy(asc(taxLines.position));
  const found = await tx
    .select({ document_id: flags.document_id, code: flags.code, severity: flags.severity })
    .from(flags)
    .where(inArray(flags.document_id, ids))
    .orderBy(asc(flags.position));
  const [linesBy, taxesBy, flagsBy] = [lines, taxes, found].map((list) =>
    Map.groupBy(list as { document_id: string }[], (row) => row.document_id),
  ) as [Map<string, typeof lines>, Map<string, typeof taxes>, Map<string, typeof found>];
  return rows.map(({ doc, client, approver }) => {
    const codes = (severity: string) =>
      (flagsBy.get(doc.id) ?? []).filter((f) => f.severity === severity).map((f) => f.code);
    return {
      doc,
      client,
      approver,
      lines: linesBy.get(doc.id) ?? [],
      taxes: taxesBy.get(doc.id) ?? [],
      errors: codes("error"),
      warnings: codes("warning"),
    };
  });
}
