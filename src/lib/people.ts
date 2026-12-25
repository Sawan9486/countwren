import { and, eq, isNull, or } from "drizzle-orm";
import { documents } from "./db/schema.ts";

/** Whoever is asking. */
export interface Person {
  id: string;
  workspace_id: string;
  /**
   * Set for visitors of the open demo, who all share one account: names this one visit. What they
   * upload belongs to it, and no other visitor can see it.
   */
  visit: string | null;
}

type Row = Pick<typeof documents.$inferSelect, "workspace_id" | "private_to">;

const seenBy = (workspaceId: string, visit: string | null) =>
  and(
    eq(documents.workspace_id, workspaceId),
    visit
      ? or(isNull(documents.private_to), eq(documents.private_to, visit))
      : isNull(documents.private_to),
  )!;

/** The documents a person may see. Every query that starts from a request goes through this. */
export const visibleTo = (person: Person) => seenBy(person.workspace_id, person.visit);

/** The documents that may be compared with this one, and named in what the checks say about it. */
export const visibleBeside = (doc: Row) => seenBy(doc.workspace_id, doc.private_to);
