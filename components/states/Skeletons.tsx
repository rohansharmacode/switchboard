import { Skeleton } from "@/components/ui/skeleton";

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-rule-soft border border-rule" role="status" aria-busy="true">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-4">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-10" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTiles({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-3 border border-rule" role="status" aria-busy="true">
      <span className="sr-only">Loading</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-4 border-r border-rule-soft p-5 last:border-r-0">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-14 w-24" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTimeline() {
  return (
    <div className="border border-rule p-6" role="status" aria-busy="true">
      <span className="sr-only">Loading</span>
      <div className="flex h-40 items-end justify-around">
        {[0.6, 0.85, 0.5].map((h, i) => (
          <div key={i} className="flex flex-col items-center gap-2">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="w-px" style={{ height: `${h * 100}px` }} />
          </div>
        ))}
      </div>
      <div className="border-t border-rule-soft" />
    </div>
  );
}
