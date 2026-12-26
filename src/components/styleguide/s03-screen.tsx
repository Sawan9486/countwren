"use client";

import { useState } from "react";
import { DropArea } from "@/components/inbox/drop-area";
import { ListContext } from "@/components/inbox/inbox";
import { InboxCard } from "@/components/inbox/inbox-card";
import { InboxColumn, InboxSlot, MainFrame } from "@/components/inbox/inbox-column";
import { ApproveButton } from "@/components/review/approve-button";
import { ChecksList } from "@/components/review/checks-list";
import type { Mark } from "@/components/review/document-page";
import { DocumentViewer } from "@/components/review/document-viewer";
import { LineItemsTable, type LineItem } from "@/components/review/line-items-table";
import { Figure, ProblemBanner } from "@/components/review/problem-banner";
import { ReviewLayout, type ReviewTab } from "@/components/review/review-layout";
import { TotalBar } from "@/components/review/total-bar";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { TextField } from "@/components/ui/field";
import { ModeTag } from "@/components/ui/mode-tag";
import { MoneyInput } from "@/components/ui/money-input";
import { Rail } from "@/components/ui/rail";
import { FIRMS } from "@/lib/samples/firms";
import { WAITING } from "./demo-documents";

const NUMBER = `${FIRMS.courier.code}-3391`;
const FILENAME = `S03-${FIRMS.courier.slug}-${NUMBER}.pdf`;

const LIST = {
  documents: [],
  samples: [],
  documentsAt: "/styleguide/screen",
  listAt: "/styleguide",
  name: "inbox",
};

/** The main screen with sample S03, whose printed subtotal is wrong. A picture of it: nothing is saved. */
export function S03Screen({ marks, lines }: { marks: Mark[]; lines: LineItem[] }) {
  const [tab, setTab] = useState<ReviewTab>("fields");
  return (
    <ListContext value={LIST}>
      <MainFrame
        rail={
          <Rail current="inbox" counts={{ inbox: WAITING.length }} hideOnPhone fromPublicPage />
        }
      >
        <InboxColumn hideOnPhone intro="8 to check, 5 need you" tag={<ModeTag mode="fixture" />}>
          {WAITING.map((doc) => (
            <InboxSlot key={doc.id}>
              <InboxCard document={doc} href="/styleguide/screen" selected={doc.id === "S03"} />
            </InboxSlot>
          ))}
          <InboxSlot className="xl:pt-1.5">
            <DropArea />
          </InboxSlot>
        </InboxColumn>
        <ReviewLayout
          filename={FILENAME}
          tab={tab}
          onTab={setTab}
          viewer={
            <DocumentViewer
              filename={FILENAME}
              source={{
                kind: "pictures",
                pages: ["/samples/pages/S03-1.webp"],
                marks: marks.filter((mark) => !mark.field.startsWith("line_items")),
              }}
              problems={["subtotal"]}
            />
          }
          total={<TotalBar value="1070.00" currency="USD" />}
          actions={
            <div className="flex gap-2.5">
              <Button variant="quiet" size="lg" className="flex-1">
                Skip
              </Button>
              <ApproveButton errors={1} />
            </div>
          }
          fields={
            <>
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-lg tracking-[-0.3px]">Check this invoice</h2>
              </div>
              <ProblemBanner title={`The subtotal is $63.00 too high`} fixLabel="Use $1,007.00">
                The lines add up to <Figure>$1,007.00</Figure>, but the invoice says{" "}
                <Figure>$1,070.00</Figure>.
              </ProblemBanner>
              <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-3.5">
                <TextField
                  label="Supplier"
                  defaultValue={FIRMS.courier.name}
                  className="col-span-2"
                  autoComplete="off"
                />
                <TextField label="Invoice number" mono defaultValue={NUMBER} autoComplete="off" />
                <TextField label="Currency" defaultValue="US dollar" readOnly />
                <DateInput label="Invoice date" value="2026-11-16" country="US" />
                <DateInput label="Due date" value="2026-11-30" country="US" />
                <MoneyInput
                  label="Subtotal"
                  value="1070.00"
                  currency="USD"
                  error="Doesn't match the lines"
                />
                <MoneyInput label="Sales tax" value="0.00" currency="USD" />
              </div>
              <div className="mt-4 max-lg:hidden">
                <TotalBar value="1070.00" currency="USD" />
              </div>
              <h3 className="mt-6 mb-1 text-md">Checks</h3>
              <ChecksList
                checks={[
                  { label: "Line items match the subtotal", result: "fail", detail: "$63.00 off" },
                  { label: "Each line multiplies out", result: "pass" },
                  { label: "Subtotal plus tax is the total", result: "pass" },
                  { label: "Due date is after the invoice date", result: "pass" },
                  { label: "Not a duplicate", result: "pass" },
                ]}
              />
              <h3 className="mt-6 mb-2 text-md">{lines.length} lines</h3>
              <LineItemsTable lines={lines} currency="USD" compact />
            </>
          }
        />
      </MainFrame>
    </ListContext>
  );
}
