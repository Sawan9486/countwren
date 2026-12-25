import type { ReactNode } from "react";
import { Inbox } from "@/components/inbox/inbox";
import { requireUser } from "@/lib/auth";
import { countByStatus, listInbox, listSamples } from "@/lib/documents";
import { getEnv } from "@/lib/env";
import { failStuck } from "@/lib/reading/read-document";

/** The inbox stays where it is while documents open and close beside it. */
export default async function MainLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  await failStuck(user.workspace_id);
  const [waiting, samples, counts] = await Promise.all([
    listInbox(user),
    listSamples(user),
    countByStatus(user),
  ]);
  return (
    <Inbox
      publicDemo={getEnv().PUBLIC_DEMO}
      counts={{ inbox: counts.inbox, ready: counts.ready }}
      documents={waiting.map((doc) => ({
        id: doc.id,
        filename: doc.filename,
        mime: doc.mime,
        sampleId: doc.sample_id,
        supplier: doc.supplier_name,
        total: doc.total,
        currency: doc.currency,
        issueDate: doc.issue_date,
        status: doc.status,
        flags: doc.flags,
      }))}
      samples={samples.map((doc) => ({
        documentId: doc.id,
        sampleId: doc.sample_id!,
        supplier: doc.supplier_name ?? doc.sample_id!,
        total: doc.total,
        currency: doc.currency,
        photo: doc.mime !== "application/pdf",
      }))}
    >
      {children}
    </Inbox>
  );
}
