import type { RunEvent, Stage } from "@/lib/api/types";
import { EmptyState } from "@/components/states/EmptyState";
import { StageGroup } from "./StageGroup";
import { STAGE_ORDER } from "./source";
import { copy } from "@/lib/copy";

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

  return (
    <div className="glass overflow-hidden">
      <div className="grid grid-cols-[6rem_8.5rem_1fr_5rem] gap-4 border-b border-rule-soft bg-paper-3 px-5 py-3">
        <span className="label">Time</span>
        <span className="label">Source</span>
        <span className="label">Step</span>
        <span className="label text-right">Credits</span>
      </div>
      {stages.map((s) => (
        <StageGroup key={s} stage={s} events={byStage.get(s)!} active={running && s === latest} />
      ))}
    </div>
  );
}
