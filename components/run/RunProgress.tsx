"use client";

import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";
import type { Counters, RunEvent } from "@/lib/api/types";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { StatusDot, type DotTone } from "@/components/ui/status-dot";
import { useTickUp } from "@/components/ui/use-tick-up";
import { copy } from "@/lib/copy";
import { usd } from "@/components/verda/format";
import { RAIL, RAIL_OF, type RailStage } from "./source";

const nf = new Intl.NumberFormat("en-US");

function Tick({ value }: { value: number }) {
  return <>{nf.format(useTickUp(value, 0))}</>;
}

type Props = {
  campaignId: string;
  events: RunEvent[];
  counters: Counters | null;
  done: boolean;
  /** The run ended with an error: stages after the failing one are not shown as complete. */
  failed?: boolean;
  running: boolean;
  statusText: string;
  tone: DotTone;
};

/**
 * Compact run progress: status, one progress bar, six stage cells with their
 * step count and credits, then the stream counters in one row.
 */
export function RunProgress({ campaignId, events, counters, done, failed = false, running, statusText, tone }: Props) {
  const r = copy.run;
  const steps = new Map<RailStage, number>();
  const spent = new Map<RailStage, number>();
  const back = new Map<RailStage, number>();
  for (const e of events) {
    const s = RAIL_OF[e.stage];
    steps.set(s, (steps.get(s) ?? 0) + 1);
    if (e.credits_delta < 0) spent.set(s, (spent.get(s) ?? 0) - e.credits_delta);
    if (e.credits_delta > 0) back.set(s, (back.get(s) ?? 0) + e.credits_delta);
  }
  const latest = events.length ? RAIL.indexOf(RAIL_OF[events[events.length - 1].stage]) : -1;
  // The error event sits in the done stage; the run actually stopped in the last stage that did work.
  const lastWork = failed ? [...events].reverse().find((e) => e.stage !== "done") : undefined;
  const failedAt = failed ? (lastWork ? RAIL.indexOf(RAIL_OF[lastWork.stage]) : 0) : -1;
  const complete = done && !failed;
  const finished = complete ? RAIL.length : failed ? failedAt : Math.max(0, latest);
  const refunds = events.filter((e) => e.credits_delta > 0);
  const refunded = refunds.reduce((s, e) => s + e.credits_delta, 0);
  const hasLlm = counters?.llm_calls !== undefined || counters?.llm_cost_usd !== undefined;

  return (
    <section aria-label={r.progressTitle} className="glass overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 pt-4 pb-3">
        <p role="status" className="flex items-center gap-2.5 text-body font-semibold text-ink">
          <StatusDot tone={tone} pulse={running} />
          {statusText}
        </p>
        <span className="num font-mono text-small text-ink-3">{r.stagesOf(finished, RAIL.length)}</span>
        {complete && (
          <Link href={`/c/${campaignId}/competitors`} className={cn(buttonVariants({ variant: "primary" }), "group ml-auto")}>
            {copy.campaign.seeTriggers}
            <ArrowRight aria-hidden className="transition-transform group-hover:translate-x-0.5" />
          </Link>
        )}
      </header>

      <div className="px-5">
        <div aria-hidden className="h-1.5 overflow-hidden rounded-box bg-paper-2">
          <div className={cn("h-full transition-[width] duration-500", failed ? "bg-bad" : "bg-accent")} style={{ width: `${((failed ? failedAt + 1 : finished) / RAIL.length) * 100}%` }} />
        </div>
      </div>

      <ol aria-label={r.railTitle} className="grid grid-cols-2 gap-2 px-5 py-4 sm:grid-cols-3 lg:grid-cols-6">
        {RAIL.map((stage, i) => {
          const isFailed = i === failedAt;
          const isDone = complete || (failed ? i < failedAt : i < latest);
          const isActive = !done && !failed && i === latest;
          const n = steps.get(stage) ?? 0;
          return (
            <li
              key={stage}
              aria-current={isActive ? "step" : undefined}
              className={cn(
                "flex min-w-0 flex-col gap-1.5 rounded-box border px-3 py-2.5",
                isActive ? "border-accent bg-accent-soft" : isFailed ? "border-bad/40" : "border-rule-soft",
              )}
            >
              <span className="flex items-center gap-2">
                <span
                  aria-hidden
                  className={cn(
                    "grid size-5 shrink-0 place-items-center rounded-box font-mono text-micro leading-none tracking-normal tabular-nums",
                    isDone ? "bg-accent text-accent-ink" : isFailed ? "bg-bad text-paper" : isActive ? "border border-accent text-accent" : "border border-rule-soft text-ink-3",
                  )}
                >
                  {isDone ? <Check className="size-3" strokeWidth={3} /> : isFailed ? <X className="size-3" strokeWidth={3} /> : i + 1}
                </span>
                <span className={cn("truncate text-small font-semibold", isDone || isActive || isFailed ? "text-ink" : "text-ink-3")}>
                  {r.stages[stage]}
                </span>
              </span>
              <span className="flex items-baseline justify-between gap-2 font-mono text-label">
                <span className="text-ink-3">
                  {isActive && running ? r.running : n > 0 ? r.stepCount(n) : isDone ? "" : r.waiting}
                </span>
                <span className="num flex items-baseline gap-1.5">
                  {back.get(stage) ? <span className="text-good">+{nf.format(back.get(stage)!)}</span> : null}
                  {spent.get(stage) ? <span className="text-ink">-{nf.format(spent.get(stage)!)}</span> : null}
                </span>
              </span>
            </li>
          );
        })}
      </ol>

      <dl
        className={cn(
          "grid grid-cols-2 border-t border-rule-soft sm:divide-x sm:divide-rule-soft",
          hasLlm ? "sm:grid-cols-3 lg:grid-cols-6" : "sm:grid-cols-4",
        )}
      >
        <div className="flex flex-col gap-0.5 px-5 py-3">
          <dt className="text-label text-ink-3">{r.tiles.creditsSpent}</dt>
          <dd className="num font-mono text-lead font-semibold text-ink">
            {counters ? (
              <>
                <span aria-hidden>
                  <Tick value={counters.credits_spent} />
                </span>
                <span className="sr-only" aria-live="polite" aria-atomic="true">
                  {r.tiles.creditsSpent}: {nf.format(counters.credits_spent)}
                </span>
              </>
            ) : (
              <span className="font-sans text-small font-normal text-ink-3">{r.notReported}</span>
            )}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5 px-5 py-3">
          <dt className="text-label text-ink-3">{r.counters.keenableCalls}</dt>
          <dd className="num font-mono text-lead font-semibold text-ink">{counters ? <Tick value={counters.keenable_calls} /> : "0"}</dd>
        </div>
        <div className="flex flex-col gap-0.5 px-5 py-3">
          <dt className="text-label text-ink-3">{r.counters.builtwithLookups}</dt>
          <dd className="num font-mono text-lead font-semibold text-ink">{counters ? <Tick value={counters.builtwith_lookups} /> : "0"}</dd>
        </div>
        <div className="flex flex-col gap-0.5 px-5 py-3">
          <dt className="text-label text-ink-3">{r.kpiRefunds}</dt>
          <dd className="num flex items-baseline gap-2 font-mono text-lead font-semibold text-ink">
            <Tick value={refunds.length} />
            {refunded > 0 && <span className="text-small font-medium text-good">{r.refundedNote(refunded)}</span>}
          </dd>
        </div>
        {counters?.llm_calls !== undefined && (
          <div className="flex flex-col gap-0.5 px-5 py-3" data-testid="llm-calls">
            <dt className="text-label text-ink-3">{copy.verda.counters.calls}</dt>
            <dd className="num font-mono text-lead font-semibold text-ink">
              <Tick value={counters.llm_calls} />
            </dd>
          </div>
        )}
        {counters?.llm_cost_usd !== undefined && (
          <div className="flex flex-col gap-0.5 px-5 py-3" data-testid="llm-cost">
            <dt className="text-label text-ink-3" title={copy.verda.counters.tooltip}>
              {copy.verda.counters.cost}
            </dt>
            <dd className="num font-mono text-lead font-semibold text-ink">{usd(counters.llm_cost_usd)}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
