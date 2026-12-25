import type { Metadata } from "next";
import { NothingWaiting } from "@/components/inbox/nothing-waiting";
import { Review } from "@/components/review/review";
import { requireUser } from "@/lib/auth";
import { listInbox } from "@/lib/documents";
import { reviewDocument } from "@/lib/review/document";
import { marksOf } from "@/lib/samples/marks";

export const metadata: Metadata = { title: "Inbox" };

/** The first document that waits is open beside the list. On phones there is only the list. */
export default async function InboxPage() {
  const user = await requireUser();
  const [first] = await listInbox(user);
  const document = first && (await reviewDocument(user, first.id));
  if (!document) return <NothingWaiting />;
  return (
    <Review
      key={`${document.id} ${document.version}`}
      document={document}
      marks={marksOf(document.sampleId)}
      hideOnPhone
    />
  );
}
