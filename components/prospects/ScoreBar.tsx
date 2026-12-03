import { cn } from "@/components/ui/cn";

/** Intent score from the backend, 0 to 100, drawn as a hairline bar. */
export function ScoreBar({ score, className }: { score: number; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score}
        className="h-2 w-28 border border-rule bg-paper"
      >
        <div className="h-full bg-accent" style={{ width: `${score}%` }} />
      </div>
      <span className="w-8 font-mono text-body tabular-nums">{score}</span>
    </div>
  );
}
