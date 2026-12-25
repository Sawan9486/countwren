import { PageLoading } from "@/components/ui/page-loading";
import { Skeleton } from "@/components/ui/skeleton";

export default function ExportsLoading() {
  return (
    <PageLoading
      current="exports"
      title="Exports"
      intro="Files you can download again for 30 days."
    >
      <div className="max-w-xl space-y-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center justify-between rounded-card bg-surface p-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3.5 w-56" />
            </div>
            <Skeleton className="h-9 w-28 rounded-full" />
          </div>
        ))}
      </div>
    </PageLoading>
  );
}
