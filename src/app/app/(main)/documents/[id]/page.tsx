import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Review } from "@/components/review/review";
import { requireUser } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { reviewDocument } from "@/lib/review/document";
import { marksOf } from "@/lib/samples/marks";

export const metadata: Metadata = { title: "Document" };

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ replay?: string }>;
}) {
  const user = await requireUser();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const document = await reviewDocument(user, id.data);
  if (!document) notFound();
  const replay =
    (await searchParams).replay === "1" && document.sampleId !== null && document.reading !== null;
  return (
    <Review
      key={`${document.id} ${document.version} ${replay}`}
      document={document}
      marks={marksOf(document.sampleId)}
      replayMs={
        replay
          ? Math.min(5000, document.reading!.durationMs * getEnv().FIXTURE_DELAY_SCALE)
          : undefined
      }
    />
  );
}
