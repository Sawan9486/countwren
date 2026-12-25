import { FieldSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function DocumentLoading() {
  return (
    <div data-loading className="min-w-0 lg:grid lg:grid-cols-[minmax(0,1fr)_22.5rem] xl:contents">
      <div className="px-4 pt-3 max-lg:hidden md:px-5 xl:px-6 xl:pt-6">
        <Skeleton className="mb-5 h-9 w-56" />
        <Skeleton className="mx-auto aspect-[1/1.3] max-w-160 rounded-doc bg-surface" />
      </div>
      <div className="space-y-4 bg-surface px-4 py-5 md:px-6 lg:rounded-l-panel">
        <p role="status" className="text-lg font-extrabold">
          Opening the document…
        </p>
        {Array.from({ length: 6 }, (_, i) => (
          <FieldSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
