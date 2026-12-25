import { and, eq } from "drizzle-orm";
import type { Transaction } from "../db";
import { auditEvents, documents } from "../db/schema";
import { canMove } from "./status";

type Status = (typeof documents.$inferSelect)["status"];

/** Moves a document if it is still where it is expected to be, and writes that down. */
export async function move(
  tx: Transaction,
  id: string,
  from: Status,
  to: Status,
  user_id: string | null = null,
  note: string | null = null,
): Promise<boolean> {
  if (!canMove(from, to)) return false;
  const moved = await tx
    .update(documents)
    .set({ status: to })
    .where(and(eq(documents.id, id), eq(documents.status, from)))
    .returning({ id: documents.id });
  if (moved.length === 0) return false;
  await tx.insert(auditEvents).values({
    document_id: id,
    user_id,
    action: "status",
    field: "status",
    old_value: from,
    new_value: to,
    note,
  });
  return true;
}
