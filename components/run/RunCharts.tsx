"use client";

import type { Counters, RunEvent, Source, Stage } from "@/lib/api/types";
import { BarChart, ChartPanel, KpiRow, KpiTile, MiniRing, Sparkline, nf } from "@/components/charts";
import { useTickUp } from "@/components/ui/use-tick-up";
import { copy } from "@/lib/copy";
import { RAIL, RAIL_OF, SOURCE_LABEL, STAGE_ORDER } from "./source";

const SOURCES: Source[] = ["keenable", "builtwith", "creem", "llm", "system"];
export const SOURCE_VAR: Record<Source, string> = {
  keenable: "var(--src-keenable)",
  builtwith: "var(--src-builtwith)",
  creem: "var(--src-creem)",
  llm: "var(--src-llm)",
  system: "var(--src-system)",
};

/** How far the rail has come: stages finished and the stage now running. */
export function railProgress(events: RunEvent[], done: boolean) {
  const latest = events.length ? RAIL.indexOf(RAIL_OF[events[events.length - 1].stage]) : -1;
  const finished = done ? RAIL.length : Math.max(0, latest);
  const current = !done && latest >= 0 ? RAIL[latest] : null;
  return { finished, total: RAIL.length, current };
}

function Tick({ value }: { value: number }) {
  return <>{nf.format(useTickUp(value, 0))}</>;
}

function NotReported() {
  return <span className="font-sans text-small font-normal tracking-normal text-ink-3">{copy.run.notReported}</span>;
}

type KpiProps = { events: RunEvent[]; counters: Counters | null; done: boolean };

/** Four run tiles: credits used, events, stages done, refunds. */
export function RunKpis({ events, counters, done }: KpiProps) {
  const r = copy.run;
  const sources = new Set(events.map((e) => e.source)).size;
  const refunds = events.filter((e) => e.credits_delta > 0);
  const refunded = refunds.reduce((s, e) => s + e.credits_delta, 0);
  const progress = railProgress(events, done);
  const credits = events.map((e) => e.counters.credits_spent);

  return (
    <KpiRow label={r.kpiTitle} className="md:grid-cols-4">
      <KpiTile
        label={r.tiles.creditsSpent}
        value={
          counters ? (
            <>
              <span aria-hidden>
                <Tick value={counters.credits_spent} />
              </span>
              <span className="sr-only" aria-live="polite" aria-atomic="true">
                {r.tiles.creditsSpent}: {nf.format(counters.credits_spent)}
              </span>
            </>
          ) : (
            <NotReported />
          )
        }
        sub={counters ? r.creditsSub(counters.keenable_calls, counters.builtwith_lookups) : undefined}
        visual={<Sparkline values={credits} color="var(--src-creem)" label={r.creditsSparkLabel} />}
      />
      <KpiTile
        label={r.kpiEvents}
        value={<Tick value={events.length} />}
        sub={events.length ? r.eventsSub(sources) : r.tooltipsKpi.events}
        visual={<span aria-hidden className="block size-9" />}
      />
      <KpiTile
        label={r.kpiStages}
        value={progress.finished}
        unit={`/ ${progress.total}`}
        sub={
          progress.current
            ? r.stagesNow(r.stages[progress.current])
            : progress.finished === progress.total
              ? r.stagesAll
              : r.stagesNone
        }
        visual={<MiniRing value={progress.finished / progress.total} />}
      />
      <KpiTile
        label={r.kpiRefunds}
        value={<Tick value={refunds.length} />}
        sub={refunds.length ? r.refundsSub(refunded) : r.refundsNone}
        visual={events.length ? <MiniRing value={refunds.length / events.length} color="var(--good)" /> : undefined}
      />
    </KpiRow>
  );
}

/** Horizontal bars: how many events each source produced, in source colours. */
export function EventsBySource({ events }: { events: RunEvent[] }) {
  const r = copy.run;
  const data = SOURCES.map((s) => ({
    key: s,
    label: SOURCE_LABEL[s],
    value: events.filter((e) => e.source === s).length,
    color: SOURCE_VAR[s],
  }));
  return (
    <ChartPanel title={r.bySourceTitle} hint={r.bySourceHint} aside={<span className="num font-mono text-label text-ink-3">{nf.format(events.length)}</span>}>
      {events.length ? <BarChart title={r.bySourceAria} data={data} /> : <p className="text-small text-ink-3">{r.chartEmpty}</p>}
    </ChartPanel>
  );
}

/** Horizontal bars: credits spent in each stage. Refunds are named in the hint. */
export function CreditsPerStage({ events }: { events: RunEvent[] }) {
  const r = copy.run;
  const spent = new Map<Stage, number>();
  let refunded = 0;
  for (const e of events) {
    if (e.credits_delta < 0) spent.set(e.stage, (spent.get(e.stage) ?? 0) - e.credits_delta);
    if (e.credits_delta > 0) refunded += e.credits_delta;
  }
  const data = STAGE_ORDER.filter((s) => spent.has(s)).map((s) => ({ key: s, label: r.stageShort[s], value: spent.get(s)! }));
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <ChartPanel title={r.perStageTitle} hint={r.perStageHint(refunded)} aside={<span className="num font-mono text-label text-ink-3">{nf.format(total)}</span>}>
      {data.length ? <BarChart title={r.perStageAria} data={data} /> : <p className="text-small text-ink-3">{r.chartEmpty}</p>}
    </ChartPanel>
  );
}
