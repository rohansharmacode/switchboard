import { cn } from "@/components/ui/cn";

export type DotTone = "live" | "good" | "warn" | "bad" | "idle";

// One accent for live and good, red and amber only for problems.
const TONE: Record<DotTone, string> = {
  live: "bg-accent",
  good: "bg-accent",
  warn: "bg-warn",
  bad: "bg-danger",
  idle: "bg-ink-3",
};

/**
 * 6px status dot, the one round shape the system allows.
 * pulse draws a ring that grows and fades every 1.8s; pass it only while something is live.
 */
export function StatusDot({ tone = "idle", pulse = false, className }: { tone?: DotTone; pulse?: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("relative inline-flex size-1.5 shrink-0", className)}>
      {pulse && <span className={cn("absolute inset-0 rounded-full animate-ping-soft motion-reduce:hidden", TONE[tone])} />}
      <span className={cn("relative inline-flex size-1.5 rounded-full", TONE[tone])} />
    </span>
  );
}
