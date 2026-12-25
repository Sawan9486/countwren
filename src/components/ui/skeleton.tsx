import { cn } from "@/lib/cn";

export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("block animate-pulse rounded-mark bg-primary-wash", className)}
    />
  );
}

export function InboxCardSkeleton() {
  return (
    <div className="rounded-card bg-surface px-4 py-3.5">
      <div className="flex justify-between">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="mt-3 flex items-center justify-between">
        <Skeleton className="h-3.5 w-12" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
    </div>
  );
}

export function FieldSkeleton() {
  return (
    <div>
      <Skeleton className="mb-1.5 h-4 w-20" />
      <Skeleton className="h-11 w-full rounded-input" />
    </div>
  );
}
