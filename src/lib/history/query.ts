import {
  and,
  count,
  desc,
  eq,
  exists,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { getDb } from "../db";
import { clients, documents, lineItems } from "../db/schema";
import { visibleTo, type Person } from "../people";
import { TABS, type DocumentFilter, type Tab } from "./filter";

export const PAGE_SIZE = 50;

/** Text to look for, with the database's own wildcards taken literally. */
const containing = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

/** The documents a person may see that fit a filter. Every list and export of them starts here. */
export function matching(person: Person, filter: DocumentFilter): SQL {
  const { status, client, supplier, currency, by, from, to, min, max, errors, warnings, q } =
    filter;
  // Received dates are UTC days, like the ones the table shows.
  const day =
    by === "received"
      ? sql`(${documents.uploaded_at} at time zone 'UTC')::date`
      : sql`${documents.issue_date}`;
  const parts = [
    visibleTo(person),
    status && inArray(documents.status, [...TABS[status]]),
    client === "none" && isNull(documents.client_id),
    client && client !== "none" && eq(documents.client_id, client),
    supplier && eq(documents.supplier_name, supplier),
    currency && eq(documents.currency, currency),
    from && gte(day, from),
    to && lte(day, to),
    min && gte(documents.total, min),
    max && lte(documents.total, max),
    errors && gt(documents.error_count, 0),
    warnings && gt(documents.warning_count, 0),
    q &&
      or(
        ilike(documents.supplier_name, containing(q)),
        ilike(documents.invoice_number, containing(q)),
        ilike(documents.ref, containing(q)),
        exists(
          getDb()
            .select({ one: sql`1` })
            .from(lineItems)
            .where(
              and(
                eq(lineItems.document_id, documents.id),
                ilike(lineItems.description, containing(q)),
              ),
            ),
        ),
      ),
  ];
  return and(...parts.map((part) => part || undefined))!;
}

/** Newest first, 50 at a time. `after` is the last document of the page before. */
async function pageOf(where: SQL, person: Person, after?: string) {
  const db = getDb();
  const [last] = after
    ? await db
        .select({ id: documents.id, at: sql<string>`${documents.uploaded_at}::text` })
        .from(documents)
        .where(and(visibleTo(person), eq(documents.id, after)))
    : [];
  const rows = await db
    .select({
      id: documents.id,
      ref: documents.ref,
      status: documents.status,
      received: documents.uploaded_at,
      client: clients.name,
      supplier: documents.supplier_name,
      filename: documents.filename,
      number: documents.invoice_number,
      issueDate: documents.issue_date,
      currency: documents.currency,
      total: documents.total,
      errors: documents.error_count,
      warnings: documents.warning_count,
    })
    .from(documents)
    .leftJoin(clients, eq(clients.id, documents.client_id))
    .where(
      and(
        where,
        last &&
          lt(
            sql`(${documents.uploaded_at}, ${documents.id})`,
            sql`(${last.at}::timestamptz, ${last.id}::uuid)`,
          ),
      ),
    )
    .orderBy(desc(documents.uploaded_at), desc(documents.id))
    .limit(PAGE_SIZE + 1);
  const page = rows.slice(0, PAGE_SIZE);
  return {
    rows: page.map((row) => ({ ...row, received: row.received.toISOString() })),
    next: rows.length > PAGE_SIZE ? page.at(-1)!.id : null,
  };
}

export type HistoryRow = Awaited<ReturnType<typeof pageOf>>["rows"][number];

/** Everything on the history page: one page of rows, and figures for all that fit the filter. */
export async function loadHistory(person: Person, filter: DocumentFilter, after?: string) {
  const db = getDb();
  const where = matching(person, filter);
  // Each tab says how many it would show with the other filters as they are.
  const [page, byStatus, totals, suppliers, currencies] = await Promise.all([
    pageOf(where, person, after),
    db
      .select({ status: documents.status, count: count() })
      .from(documents)
      .where(matching(person, { ...filter, status: undefined }))
      .groupBy(documents.status),
    // Never across currencies. A credit note takes away, whichever sign is printed on it.
    db
      .select({
        currency: documents.currency,
        count: count(),
        total: sql<string>`sum(case when ${documents.document_type} = 'credit_note' then -abs(${documents.total}) else ${documents.total} end)::text`,
      })
      .from(documents)
      .where(and(where, isNotNull(documents.total)))
      .groupBy(documents.currency)
      .orderBy(documents.currency),
    db
      .selectDistinct({ name: documents.supplier_name })
      .from(documents)
      .where(and(visibleTo(person), isNotNull(documents.supplier_name)))
      .orderBy(documents.supplier_name),
    db
      .selectDistinct({ code: documents.currency })
      .from(documents)
      .where(and(visibleTo(person), isNotNull(documents.currency)))
      .orderBy(documents.currency),
  ]);
  const counts = Object.fromEntries(
    (Object.keys(TABS) as Tab[]).map((tab) => [
      tab,
      byStatus
        .filter(({ status }) => (TABS[tab] as readonly string[] | null)?.includes(status) ?? true)
        .reduce((sum, row) => sum + row.count, 0),
    ]),
  ) as Record<Tab, number>;
  return {
    ...page,
    counts,
    totals,
    suppliers: suppliers.map(({ name }) => name!),
    currencies: currencies.map(({ code }) => code!),
  };
}
