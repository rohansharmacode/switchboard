import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";

/** Wraps a skeleton so screen readers hear one "Loading" and nothing else. */
function Busy({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={className} role="status" aria-busy="true">
      <span className="sr-only">{copy.states.loading}</span>
      {children}
    </div>
  );
}

// Fixed widths, so the skeleton looks like real data and does not jump between renders.
const NAME_W = ["w-36", "w-28", "w-44", "w-32", "w-40", "w-24"];
const SUB_W = ["w-24", "w-32", "w-20", "w-28", "w-24", "w-36"];

/** Table placeholder: head row, then rows with an initials chip, two text lines, a pill and a number. */
export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <Busy className="glass overflow-hidden">
      <div className="flex h-10 items-center gap-4 border-b border-rule-soft bg-paper-3 px-4">
        <Skeleton className="h-2.5 w-16" />
        <Skeleton className="ml-auto h-2.5 w-12 max-sm:hidden" />
        <Skeleton className="h-2.5 w-10" />
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-14 items-center gap-3 border-b border-rule-faint px-4 last:border-0">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className={cn("h-3", NAME_W[i % NAME_W.length])} />
            <Skeleton className={cn("h-2.5", SUB_W[i % SUB_W.length])} />
          </div>
          <Skeleton className="h-5 w-16 rounded-full max-sm:hidden" />
          <Skeleton className="h-3 w-10" />
        </div>
      ))}
    </Busy>
  );
}

/**
 * KPI row placeholder in the same frame as KpiRow and KpiTile from components/charts:
 * hairline-ruled tiles with a label, a big number, a sub-line and a mini ring top right.
 */
export function SkeletonTiles({ count = 3 }: { count?: number }) {
  return (
    <Busy className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-rule-soft bg-rule-soft md:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex min-w-0 flex-col gap-2 bg-paper px-4 py-3.5">
          <div className="flex items-start justify-between gap-3">
            <Skeleton className="mt-1 h-2.5 w-20" />
            <div aria-hidden className="size-9 shrink-0 rounded-full border-4 border-rule-faint" />
          </div>
          <Skeleton className={cn("h-10", ["w-20", "w-28", "w-16", "w-24"][i % 4])} />
          <Skeleton className="h-2.5 w-32" />
        </div>
      ))}
    </Busy>
  );
}

// Bar heights in percent, shaped like a real week of activity.
const BARS = [38, 62, 48, 80, 56, 70, 44, 90, 64, 52, 76, 60];

/**
 * Chart placeholder in the same frame as ChartPanel from components/charts:
 * title and hint lines, legend chips, gridlines, then bars, an area or a donut.
 */
export function SkeletonChart({ kind = "bar", className }: { kind?: "bar" | "area" | "donut"; className?: string }) {
  return (
    <Busy className={cn("flex min-w-0 flex-col gap-3 rounded-card border border-rule-soft bg-paper p-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-2.5 w-28" />
          <Skeleton className="h-2.5 w-44" />
        </div>
        <div className="flex gap-2 max-sm:hidden">
          <Skeleton className="h-5 w-14 rounded-full" />
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
      </div>
      {kind === "donut" ? (
        <div className="flex h-44 items-center gap-6">
          <div aria-hidden className="size-36 shrink-0 rounded-full border-[18px] border-paper-2" />
          <div className="flex flex-1 flex-col gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-2">
                <Skeleton className="size-2.5 rounded-full" />
                <Skeleton className={cn("h-2.5", NAME_W[i])} />
                <Skeleton className="ml-auto h-2.5 w-8" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div aria-hidden className="relative h-44">
          <div className="absolute inset-0 flex flex-col justify-between">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="border-t border-dashed border-rule-faint" />
            ))}
          </div>
          {kind === "bar" ? (
            <div className="absolute inset-0 flex items-end gap-2 px-1">
              {BARS.map((h, i) => (
                <Skeleton key={i} className="flex-1 rounded-b-none" style={{ height: `${h}%` }} />
              ))}
            </div>
          ) : (
            <Skeleton
              className="absolute inset-x-0 bottom-0 h-[78%] rounded-none"
              style={{ clipPath: "polygon(0 70%,12% 52%,24% 60%,36% 34%,48% 44%,60% 22%,72% 36%,84% 12%,100% 26%,100% 100%,0 100%)" }}
            />
          )}
        </div>
      )}
      <div className="flex justify-between border-t border-rule-soft pt-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-2 w-8" />
        ))}
      </div>
    </Busy>
  );
}

/** Timeline placeholder: an area chart shape, kept under its old name for existing callers. */
export function SkeletonTimeline() {
  return <SkeletonChart kind="area" />;
}
