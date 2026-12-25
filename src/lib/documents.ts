import { and, asc, count, desc, eq, inArray, isNotNull } from "drizzle-orm";
import type { DocumentStatus } from "@/components/inbox/status";
import { getDb } from "./db";
import { documents } from "./db/schema";
import { visibleTo, type Person } from "./people";

const IN_INBOX: DocumentStatus[] = ["uploaded", "extracting", "failed", "needs_review"];

export async function countByStatus(person: Person) {
  const rows = await getDb()
    .select({ status: documents.status, count: count() })
    .from(documents)
    .where(visibleTo(person))
    .groupBy(documents.status);
  const of = (statuses: DocumentStatus[]) =>
    rows.filter((row) => statuses.includes(row.status)).reduce((sum, row) => sum + row.count, 0);
  return { inbox: of(IN_INBOX), ready: of(["ready"]), all: of(rows.map((row) => row.status)) };
}

/** The samples in the workspace, for the "Try a sample" list. */
export function listSamples(person: Person) {
  return getDb().query.documents.findMany({
    columns: {
      id: true,
      sample_id: true,
      supplier_name: true,
      total: true,
      currency: true,
      mime: true,
    },
    where: and(visibleTo(person), isNotNull(documents.sample_id)),
    orderBy: asc(documents.sample_id),
  });
}

/** What waits for a person: errors first, then warnings, then the newest. */
export function listInbox(person: Person) {
  return getDb().query.documents.findMany({
    where: and(visibleTo(person), inArray(documents.status, IN_INBOX)),
    orderBy: [
      desc(documents.error_count),
      desc(documents.warning_count),
      desc(documents.uploaded_at),
    ],
    with: { flags: { columns: { code: true, severity: true } } },
  });
}

/** Approved and not exported yet, the last approved first. */
export function listReady(person: Person) {
  return getDb().query.documents.findMany({
    where: and(visibleTo(person), eq(documents.status, "ready")),
    orderBy: [desc(documents.approved_at), desc(documents.id)],
  });
}
