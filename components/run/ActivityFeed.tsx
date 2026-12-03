"use client";

import { AnimatePresence, MotionConfig, motion } from "motion/react";
import type { RunEvent } from "@/lib/api/types";
import { ChartPanel, nf } from "@/components/charts";

const fmt = (n: number) => nf.format(n);
import { cn } from "@/components/ui/cn";
import { StatusDot } from "@/components/ui/status-dot";
import { isPaymentEvent } from "@/lib/api/queries";
import { copy } from "@/lib/copy";
import { LlmCallLine } from "@/components/verda/LlmCallLine";
import { SourceTag } from "./SourceTag";
import { STAGE_LABEL } from "./source";

/** The feed keeps the newest rows only, so it stays fast on long runs. */
const CAP = 50;

const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });

const GRID = "grid grid-cols-[5rem_7rem_minmax(0,1fr)_3.5rem] items-center gap-4";

function Delta({ value }: { value: number }) {
  if (value === 0) return <span className="num font-mono text-ink-3">0</span>;
  return (
    <span className={cn("num font-mono font-semibold", value < 0 ? "text-ink" : "text-good")}>
      {value > 0 ? `+${fmt(value)}` : fmt(value)}
    </span>
  );
}

/** Every run event, newest first, in a dense scrolling table. */
export function ActivityFeed({ events, running }: { events: RunEvent[]; running: boolean }) {
  const r = copy.run;
  const c = r.columns;
  const rows = events.slice(-CAP).reverse();
  return (
    <ChartPanel
      title={r.feedTitle}
      hint={r.feedNewest}
      className="pb-0"
      aside={
        <span className="flex items-center gap-2 text-label text-ink-3">
          {running && <StatusDot tone="live" pulse />}
          <span className="num rounded-chip border border-rule-soft px-1.5 font-mono text-ink-2">{fmt(events.length)}</span>
        </span>
      }
    >
      <div className="-mx-4 overflow-x-auto border-t border-rule-faint">
        <div className="min-w-[520px]">
          <div className={cn(GRID, "h-9 border-b border-rule-faint bg-paper-3 px-5")}>
            <span className="mono-label">{c.time}</span>
            <span className="mono-label">{c.source}</span>
            <span className="mono-label">{c.step}</span>
            <span className="mono-label text-right">{c.credits}</span>
          </div>
          <MotionConfig reducedMotion="user">
          <ol className="max-h-[520px] overflow-y-auto" aria-label={r.feedTitle}>
            <AnimatePresence initial={false}>
            {rows.map((e) => {
              const refund = e.credits_delta > 0;
              const pay = isPaymentEvent(e);
              const llm = e.source === "llm";
              return (
                <motion.li
                  key={e.id}
                  layout="position"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className={cn(
                    GRID,
                    "relative border-b border-rule-faint px-5 last:border-b-0 hover:bg-paper-2",
                    refund && "bg-good-bg",
                    pay && "bg-warn-bg",
                    llm ? "min-h-10 py-2" : "h-10",
                  )}
                >
                  {(refund || pay) && <span aria-hidden className={cn("absolute inset-y-0 left-0 w-0.5", refund ? "bg-good" : "bg-warn")} />}
                  <time dateTime={e.ts} className="num font-mono text-label text-ink-3">
                    {timeFmt.format(new Date(e.ts))}
                  </time>
                  <SourceTag source={e.source} />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="min-w-0 truncate text-small text-ink" title={`${STAGE_LABEL[e.stage]}: ${e.message}`}>
                      {e.message}
                    </p>
                    {llm && <LlmCallLine llm={e.llm} />}
                  </div>
                  <span className="text-right text-small">
                    <Delta value={e.credits_delta} />
                  </span>
                </motion.li>
              );
            })}
            </AnimatePresence>
          </ol>
          </MotionConfig>
        </div>
      </div>
    </ChartPanel>
  );
}
