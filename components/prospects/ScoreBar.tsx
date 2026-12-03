import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";

/** Intent score from the backend, 0 to 100: a thin bar with quarter ticks and the value in mono. */
export function ScoreBar({ score, className, wide }: { score: number; className?: string; wide?: boolean }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score}
        aria-label={copy.prospects.drawerMore.intent}
        className={cn("relative h-2 overflow-hidden rounded-full bg-paper-2 ring-1 ring-rule-soft ring-inset", wide ? "w-40" : "w-24")}
      >
        <div
          className={cn("h-full rounded-full transition-[width] duration-500 ease-out", score >= 60 ? "bg-accent" : "bg-ink-3")}
          style={{ width: `${score}%` }}
        />
        {[25, 50, 75].map((tick) => (
          <span key={tick} aria-hidden className="absolute inset-y-0 w-px bg-paper" style={{ left: `${tick}%` }} />
        ))}
      </div>
      <span className="num w-8 text-right font-mono text-body font-medium tabular-nums">{score}</span>
    </div>
  );
}
