import type { RunEvent, Stage } from "@/lib/api/types";
import { EmptyState } from "@/components/states/EmptyState";
import { cn } from "@/components/ui/cn";
import { SectionHeader } from "@/components/ui/section-header";
import { copy } from "@/lib/copy";
import { LOG_GRID, StageGroup } from "./StageGroup";
import { STAGE_ORDER } from "./source";

type RunLogProps = {
  events: RunEvent[];
  /** True while the stream is open; marks the latest stage as running. */
  running?: boolean;
};

export function RunLog({ events, running = false }: RunLogProps) {
  if (events.length === 0) {
    return <EmptyState title={copy.run.logEmptyTitle} body={copy.run.logEmptyBody} />;
  }

  const byStage = new Map<Stage, RunEvent[]>();
  for (const e of events) {
    const list = byStage.get(e.stage) ?? [];
    list.push(e);
    byStage.set(e.stage, list);
  }
  const stages = STAGE_ORDER.filter((s) => byStage.has(s));
  const latest = events[events.length - 1].stage;
  const c = copy.run.columns;

  return (
    <section aria-labelledby="run-log-title" className="flex flex-col gap-3">
      <SectionHeader id="run-log-title" label={copy.run.logTitle} count={events.length} />
      <div className="glass overflow-hidden">
        <div className={cn(LOG_GRID, "h-9 border-b border-rule-soft bg-paper-3 px-5")}>
          <span className="mono-label">{c.time}</span>
          <span className="mono-label">{c.source}</span>
          <span className="mono-label">{c.step}</span>
          <span className="mono-label text-right">{c.credits}</span>
        </div>
        {stages.map((s) => (
          <StageGroup key={s} stage={s} events={byStage.get(s)!} active={running && s === latest} />
        ))}
      </div>
    </section>
  );
}
