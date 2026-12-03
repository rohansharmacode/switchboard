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
      <div className="flex h-10 items-center gap-4 border-b border-line bg-panel-2 px-4">
        <Skeleton className="h-2.5 w-16" />
        <Skeleton className="ml-auto h-2.5 w-12 max-sm:hidden" />
        <Skeleton className="h-2.5 w-10" />
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-14 items-center gap-3 border-b border-line px-4 last:border-0">
          <Skeleton className="size-8 shrink-0 rounded-box" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className={cn("h-3 max-w-full", NAME_W[i % NAME_W.length])} />
            <Skeleton className={cn("h-2.5 max-w-full", SUB_W[i % SUB_W.length])} />
          </div>
          <Skeleton className="h-5 w-16 rounded-box max-sm:hidden" />
          <Skeleton className="h-3 w-10" />
        </div>
      ))}
    </Busy>
  );
}

/**
 * KPI row placeholder in the same frame as KpiRow and KpiTile from components/charts:
 * cells split by 1px lines, each with a label, a big number, a sub-line and a small sparkline slot.
 */
export function SkeletonTiles({ count = 3 }: { count?: number }) {
  return (
    <Busy className="grid grid-cols-2 gap-px overflow-hidden rounded-box border border-line bg-line md:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex min-w-0 flex-col gap-2 bg-panel px-4 py-3.5">
          <div className="flex items-start justify-between gap-3">
            <Skeleton className="mt-1 h-2.5 w-20" />
            <Skeleton className="h-6 w-16 shrink-0" />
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
 * title and hint lines, a legend chip, gridlines, then bars or an area.
 * kind "donut" is kept for old callers and draws labelled progress bars, the v2 replacement for donuts.
 */
export function SkeletonChart({ kind = "bar", className }: { kind?: "bar" | "area" | "donut"; className?: string }) {
  return (
    <Busy className={cn("flex min-w-0 flex-col gap-3 overflow-hidden rounded-box border border-line bg-panel p-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Skeleton className="h-2.5 w-28 max-w-full" />
          <Skeleton className="h-2.5 w-44 max-w-full" />
        </div>
        <Skeleton className="h-5 w-14 shrink-0 max-sm:hidden" />
      </div>
      {kind === "donut" ? (
        <div className="flex h-44 flex-col justify-center gap-4">
          {[72, 54, 38, 20].map((w, i) => (
            <div key={i} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <Skeleton className={cn("h-2.5", NAME_W[i])} />
                <Skeleton className="h-2.5 w-8" />
              </div>
              <div className="h-1.5 rounded-box bg-panel-2">
                <Skeleton className="h-full" style={{ width: `${w}%` }} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div aria-hidden className="relative h-44">
          <div className="absolute inset-0 flex flex-col justify-between">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="border-t border-dashed border-line" />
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
      <div className="flex justify-between border-t border-line pt-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-2 w-8" />
        ))}
      </div>
    </Busy>
  );
}

/**
 * Competitor card grid placeholder: 24px logo square and name, mono domain, status badge,
 * three stat rows and a footer action, matching the v2 competitor card pattern.
 */
export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <Busy className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-4 rounded-box border border-line bg-panel p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="size-6 shrink-0" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className={cn("h-3 max-w-full", NAME_W[i % NAME_W.length])} />
              <Skeleton className={cn("h-2.5 max-w-full", SUB_W[i % SUB_W.length])} />
            </div>
            <Skeleton className="h-[22px] w-20 shrink-0" />
          </div>
          <div className="flex flex-col gap-2.5">
            {[0, 1, 2].map((r) => (
              <div key={r} className="flex items-center justify-between">
                <Skeleton className={cn("h-2.5", ["w-24", "w-28", "w-20"][r])} />
                <Skeleton className="h-2.5 w-12" />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-line pt-3">
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="h-8 w-16" />
          </div>
        </div>
      ))}
    </Busy>
  );
}

/** Timeline placeholder: an area chart shape, kept under its old name for existing callers. */
export function SkeletonTimeline() {
  return <SkeletonChart kind="area" />;
}
