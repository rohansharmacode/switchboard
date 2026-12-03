"use client";

import { motion } from "motion/react";
import { Check } from "lucide-react";
import type { RunEvent } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { StatusDot } from "@/components/ui/status-dot";
import { copy } from "@/lib/copy";
import { RAIL, RAIL_OF, type RailStage } from "./source";

type StageRailProps = {
  events: RunEvent[];
  /** The run has finished: every stage reads as done. */
  done: boolean;
  /** The stream is open: the latest stage pulses. */
  running: boolean;
};

/** Vertical progress rail. Each stage fills as its first event arrives. */
export function StageRail({ events, done, running }: StageRailProps) {
  const counts = new Map<RailStage, number>();
  for (const e of events) counts.set(RAIL_OF[e.stage], (counts.get(RAIL_OF[e.stage]) ?? 0) + 1);
  const latest = events.length ? RAIL.indexOf(RAIL_OF[events[events.length - 1].stage]) : -1;
  const reached = done ? RAIL.length - 1 : latest;
  // Fill height of the track, in node steps. Visual only, never shown as a number.
  const fill = reached < 0 ? 0 : reached / (RAIL.length - 1);

  return (
    <ol className="relative flex flex-col" aria-label={copy.run.railTitle}>
      <span aria-hidden className="absolute top-4 bottom-4 left-[15px] w-0.5 rounded-box bg-rule-soft" />
      <motion.span
        aria-hidden
        className="absolute top-4 left-[15px] w-0.5 origin-top rounded-box bg-accent"
        initial={false}
        animate={{ height: `calc((100% - 2rem) * ${fill})` }}
        transition={{ type: "spring", stiffness: 120, damping: 24 }}
      />
      {RAIL.map((stage, i) => {
        const isDone = done || i < latest;
        const isActive = !done && i === latest;
        const count = counts.get(stage) ?? 0;
        return (
          <li key={stage} className="relative flex h-12 items-center gap-4" aria-current={isActive ? "step" : undefined}>
            <span
              className={cn(
                "relative z-10 grid size-8 shrink-0 place-items-center rounded-box border bg-paper transition-colors duration-300",
                isDone && "border-accent bg-accent text-accent-ink",
                isActive && "border-accent text-accent",
                !isDone && !isActive && "border-rule-soft text-ink-3",
              )}
            >
              {isDone ? (
                <Check aria-hidden className="size-4" strokeWidth={2.5} />
              ) : isActive ? (
                <StatusDot tone="live" pulse={running} />
              ) : (
                <span className="font-mono text-micro leading-none tracking-normal tabular-nums">{i + 1}</span>
              )}
            </span>
            <span className={cn("flex-1 text-body", isDone || isActive ? "font-medium text-ink" : "text-ink-3")}>
              {copy.run.stages[stage]}
            </span>
            <span className="num font-mono text-label text-ink-3">
              {isActive && running ? copy.run.running : count > 0 ? copy.run.stepCount(count) : isDone ? "" : copy.run.waiting}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
