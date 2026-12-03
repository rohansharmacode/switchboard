"use client";

import { motion } from "motion/react";
import type { RunEvent, Stage } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { StatusDot } from "@/components/ui/status-dot";
import { isPaymentEvent } from "@/lib/api/queries";
import { copy } from "@/lib/copy";
import { SourceTag } from "./SourceTag";
import { STAGE_LABEL, STAGE_ORDER } from "./source";

const timeFmt = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "UTC",
});

/** Shared grid so the head, stage rows and step rows line up. */
export const LOG_GRID = "grid grid-cols-[5.5rem_7.5rem_1fr_4rem] items-center gap-4";

function Delta({ value }: { value: number }) {
  if (value === 0) return <span className="num font-mono text-ink-3">0</span>;
  return (
    <span className={cn("num font-mono font-semibold", value < 0 ? "text-ink" : "text-good")}>
      {value > 0 ? `+${value}` : `${value}`}
    </span>
  );
}

type StageGroupProps = {
  stage: Stage;
  events: RunEvent[];
  active?: boolean;
};

export function StageGroup({ stage, events, active = false }: StageGroupProps) {
  const credits = events.reduce((sum, e) => sum + e.credits_delta, 0);
  const index = STAGE_ORDER.indexOf(stage) + 1;

  return (
    <section className="border-b border-rule-soft last:border-b-0">
      <header className="flex h-10 items-center gap-3 border-b border-rule-faint bg-paper-3/60 px-5">
        <span className="num font-mono text-micro text-ink-3">{String(index).padStart(2, "0")}</span>
        <h3 className="text-small font-semibold">{STAGE_LABEL[stage]}</h3>
        {active && (
          <span className="inline-flex h-6 items-center gap-2 rounded-chip bg-accent-soft px-2 font-mono text-micro tracking-[0.06em] text-accent uppercase">
            <StatusDot tone="live" pulse />
            {copy.run.running}
          </span>
        )}
        <span className="mono-label ml-auto">{copy.run.stepCount(events.length)}</span>
        <span className="w-16 text-right text-small">
          <Delta value={credits} />
        </span>
      </header>
      <ol>
        {events.map((e) => {
          const refund = e.credits_delta > 0;
          const pay = isPaymentEvent(e);
          return (
            <motion.li
              key={e.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className={cn(
                LOG_GRID,
                "relative min-h-10 border-t border-rule-faint px-5 py-1.5 transition-colors first:border-t-0 hover:bg-paper-3",
                refund && "bg-good-bg/60",
                pay && "bg-warn-bg/60",
              )}
            >
              {(refund || pay) && (
                <span aria-hidden className={cn("absolute inset-y-0 left-0 w-0.5", refund ? "bg-good" : "bg-warn")} />
              )}
              <time dateTime={e.ts} className="num font-mono text-label text-ink-3">
                {timeFmt.format(new Date(e.ts))}
              </time>
              <SourceTag source={e.source} />
              <p className="min-w-0 truncate text-small text-ink" title={e.message}>
                {e.message}
              </p>
              <span className="text-right text-small">
                <Delta value={e.credits_delta} />
              </span>
            </motion.li>
          );
        })}
      </ol>
    </section>
  );
}
