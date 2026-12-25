import type { Metadata } from "next";
import { z } from "zod";
import { History } from "@/components/history/history";
import { AppShell } from "@/components/ui/app-shell";
import { requireUser } from "@/lib/auth";
import { listClients } from "@/lib/clients";
import { getDb } from "@/lib/db";
import { readFilter, type SearchParams } from "@/lib/history/filter";
import { loadHistory } from "@/lib/history/query";

export const metadata: Metadata = { title: "History" };

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const filter = readFilter(params);
  const after = z.uuid().safeParse(params.after).data;
  const [{ suppliers, currencies, ...history }, clients] = await Promise.all([
    loadHistory(user, filter, after),
    listClients(getDb(), user.workspace_id),
  ]);
  return (
    <AppShell current="history" title="History" intro="Every document, newest first.">
      <History
        {...history}
        filter={filter}
        first={!after}
        choices={{ suppliers, currencies, clients: clients.map(({ id, name }) => ({ id, name })) }}
      />
    </AppShell>
  );
}
