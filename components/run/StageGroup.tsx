import type { RunEvent, Stage } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { SourceTag } from "./SourceTag";
import { STAGE_LABEL, STAGE_ORDER } from "./source";

const timeFmt = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "UTC",
});

function Delta({ value }: { value: number }) {
  if (value === 0) return <span className="num text-ink-3">0</span>;
  return (
    <span className={cn("num font-semibold", value < 0 ? "text-ink" : "text-good")}>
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
      <header className="flex items-center gap-4 px-5 pt-5 pb-3">
        <span className="icon-box num size-9 text-small font-medium text-ink-2">{String(index).padStart(2, "0")}</span>
        <h3 className="text-lead font-semibold">{STAGE_LABEL[stage]}</h3>
        {active && (
          <span className="label inline-flex items-center gap-2 rounded-full bg-[#dbeafe] px-2.5 py-0.5 text-accent">
            <span aria-hidden className="sb-blink size-2 rounded-full bg-accent" />
            Running
          </span>
        )}
        <span className="label ml-auto">
          {events.length} {events.length === 1 ? "step" : "steps"}
        </span>
        <span className="label w-28 text-right">
          <Delta value={credits} /> cr
        </span>
      </header>
      <ol className="pb-2">
        {events.map((e) => (
          <li
            key={e.id}
            className="grid grid-cols-[6rem_8.5rem_1fr_5rem] items-baseline gap-4 border-b border-rule-soft px-5 py-2.5 last:border-b-0"
          >
            <time dateTime={e.ts} className="num font-mono text-small text-ink-3">
              {timeFmt.format(new Date(e.ts))}
            </time>
            <SourceTag source={e.source} />
            <p className="text-body">{e.message}</p>
            <span className="text-right text-body">
              <Delta value={e.credits_delta} />
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
