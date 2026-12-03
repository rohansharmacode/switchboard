import { cn } from "@/components/ui/cn";

export type DotTone = "live" | "good" | "warn" | "bad" | "idle";

const TONE: Record<DotTone, string> = {
  live: "bg-accent",
  good: "bg-good",
  warn: "bg-warn",
  bad: "bg-bad",
  idle: "bg-ink-3",
};

/** Small status dot. pulse adds a soft ring while something is live. */
export function StatusDot({ tone = "idle", pulse = false, className }: { tone?: DotTone; pulse?: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("relative inline-flex size-2 shrink-0", className)}>
      {pulse && <span className={cn("absolute inset-0 rounded-full animate-ping-soft", TONE[tone])} />}
      <span className={cn("relative inline-flex size-2 rounded-full", TONE[tone])} />
    </span>
  );
}
