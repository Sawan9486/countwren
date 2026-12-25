import { asc, eq } from "drizzle-orm";
import type { Database, Transaction } from "../db";
import { clients } from "../db/schema";
import { matchClient } from "./match";

export const listClients = (db: Database | Transaction, workspaceId: string) =>
  db.select().from(clients).where(eq(clients.workspace_id, workspaceId)).orderBy(asc(clients.name));

export const clientFor = async (
  tx: Transaction,
  workspaceId: string,
  buyer: { name: string | null; tax_id: string | null },
) => matchClient(await listClients(tx, workspaceId), buyer);
