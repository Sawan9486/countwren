import type { Metadata } from "next";
import Link from "next/link";
import { Review } from "@/components/review/review";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth";
import { listReady } from "@/lib/documents";
import { reviewDocument } from "@/lib/review/document";
import { marksOf } from "@/lib/samples/marks";

export const metadata: Metadata = { title: "Ready" };

export default async function ReadyPage() {
  const user = await requireUser();
  const [first] = await listReady(user);
  const document = first && (await reviewDocument(user, first.id));
  if (!document)
    return (
      <section className="px-4 pb-24 md:px-5 xl:col-span-2 xl:px-6 xl:pt-6">
        <div className="rounded-card bg-surface">
          <EmptyState
            title="Nothing to export"
            action={
              <div className="flex flex-wrap justify-center gap-2.5">
                <Link href="/app" className={buttonClass({ size: "sm" })}>
                  Go to the inbox
                </Link>
                <Link href="/app/exports" className={buttonClass({ variant: "quiet", size: "sm" })}>
                  See past exports
                </Link>
              </div>
            }
          >
            Documents come here when you approve them.
          </EmptyState>
        </div>
      </section>
    );
  return (
    <Review
      key={`${document.id} ${document.version}`}
      document={document}
      marks={marksOf(document.sampleId)}
      hideOnPhone
    />
  );
}
