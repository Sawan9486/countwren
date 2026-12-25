import { PageLoading } from "@/components/ui/page-loading";
import { Skeleton } from "@/components/ui/skeleton";

export default function HistoryLoading() {
  return (
    <PageLoading current="history" title="History" intro="Every document, newest first.">
      <Skeleton className="h-11 w-full max-w-lg rounded-full" />
      <Skeleton className="mt-4 h-11 w-full max-w-80 rounded-input" />
      <div className="mt-4 divide-y divide-divider rounded-card bg-surface">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex h-12 items-center justify-between gap-6 px-4">
            <Skeleton className="h-3.5 w-24 max-sm:hidden" />
            <Skeleton className="h-3.5 w-48" />
            <Skeleton className="h-3.5 w-20" />
          </div>
        ))}
      </div>
    </PageLoading>
  );
}
