"use client";

import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { signOut } from "@/app/login/actions";
import { ExportDialog } from "@/components/exports/export-dialog";
import { ListContext } from "@/components/inbox/inbox";
import { InboxCard, type InboxDocument } from "@/components/inbox/inbox-card";
import { InboxColumn, InboxSlot, MainFrame } from "@/components/inbox/inbox-column";
import { AppModeTag } from "@/components/reading/provider";
import { Button } from "@/components/ui/button";
import { Rail } from "@/components/ui/rail";

/** The main screen once more, with what is approved in the list and one button to export it. */
export function Ready({
  documents,
  counts,
  children,
}: {
  documents: InboxDocument[];
  counts: { inbox: number; ready: number };
  children: ReactNode;
}) {
  const openId = usePathname().split("/")[3];
  const router = useRouter();
  const [exporting, setExporting] = useState(false);
  const list = useMemo(
    () => ({
      documents,
      samples: [],
      documentsAt: "/app/ready",
      listAt: "/app/ready",
      name: "approved documents",
    }),
    [documents],
  );
  const count = documents.length;
  return (
    <ListContext value={list}>
      <MainFrame
        rail={
          <Rail
            current="ready"
            counts={counts}
            hideOnPhone={openId !== undefined}
            onSignOut={signOut}
          />
        }
      >
        <InboxColumn
          title="Ready"
          hideOnPhone={openId !== undefined}
          intro={count === 0 ? "Nothing to export" : `${count} approved, not exported yet`}
          tag={<AppModeTag />}
          add={
            count > 0 && (
              <Button size="sm" className="shrink-0" onClick={() => setExporting(true)}>
                Export these
              </Button>
            )
          }
        >
          {documents.map((doc, i) => (
            <InboxSlot key={doc.id}>
              <InboxCard
                document={doc}
                href={`/app/ready/${doc.id}`}
                selected={doc.id === openId}
                selectedWhenWide={openId === undefined && i === 0}
              />
            </InboxSlot>
          ))}
        </InboxColumn>
        {children}
      </MainFrame>
      <ExportDialog
        wanted={exporting ? { documentIds: documents.map((doc) => doc.id) } : null}
        count={count}
        approved={count}
        onClose={() => setExporting(false)}
        onExported={() => router.push("/app/ready")}
      />
    </ListContext>
  );
}
