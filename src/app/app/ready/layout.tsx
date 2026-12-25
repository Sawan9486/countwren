import type { ReactNode } from "react";
import { Ready } from "@/components/ready/ready";
import { requireUser } from "@/lib/auth";
import { countByStatus, listReady } from "@/lib/documents";

export default async function ReadyLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const [approved, counts] = await Promise.all([listReady(user), countByStatus(user)]);
  return (
    <Ready
      counts={{ inbox: counts.inbox, ready: counts.ready }}
      documents={approved.map((doc) => ({
        id: doc.id,
        filename: doc.filename,
        supplier: doc.supplier_name,
        total: doc.total,
        currency: doc.currency,
        issueDate: doc.issue_date,
        status: doc.status,
      }))}
    >
      {children}
    </Ready>
  );
}
