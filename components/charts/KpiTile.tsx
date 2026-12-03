import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * One headline number: mono uppercase label, big value, a sub-line that says
 * where the number comes from, and an optional mini ring or sparkline.
 * Never pass a delta the API did not return.
 */
export function KpiTile({
  label,
  value,
  unit,
  sub,
  visual,
  className,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  sub?: ReactNode;
  /** A MiniRing or Sparkline, drawn top right. */
  visual?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2 bg-paper px-4 py-3.5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-micro font-medium tracking-wide text-ink-3 uppercase">{label}</p>
        {visual && <div className="shrink-0">{visual}</div>}
      </div>
      <p className="flex items-baseline gap-1.5">
        <span className="num font-mono text-stat leading-none font-semibold tracking-tight text-ink">{value}</span>
        {unit && <span className="text-small text-ink-3">{unit}</span>}
      </p>
      {sub && <p className="line-clamp-2 text-label text-ink-3">{sub}</p>}
    </div>
  );
}

/** A hairline-ruled row of KPI tiles that wraps on small screens. */
export function KpiRow({ children, label, className }: { children: ReactNode; label: string; className?: string }) {
  return (
    <section
      aria-label={label}
      className={cn(
        "grid grid-cols-2 gap-px overflow-hidden rounded-card border border-rule-soft bg-rule-soft md:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]",
        className,
      )}
    >
      {children}
    </section>
  );
}
