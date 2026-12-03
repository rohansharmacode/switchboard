"use client";

import type { Trigger } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { formatDate, formatMonth, triggerDate, TRIGGER_LABEL } from "./format";

const DAY = 86_400_000;
const AXIS = 44; // px reserved under the baseline for month labels
const HEIGHTS = [150, 230];

type TriggerTimelineProps = {
  triggers: Trigger[];
  selectedId?: string;
  onSelect?: (id: string) => void;
};

/** Horizontal dated timeline of switch triggers. The signature view. */
export function TriggerTimeline({ triggers, selectedId, onSelect }: TriggerTimelineProps) {
  const items = triggers
    .map((t) => ({ t, d: triggerDate(t) }))
    .sort((a, b) => a.d.getTime() - b.d.getTime());
  if (items.length === 0) return null;

  const min = items[0].d.getTime();
  const max = items[items.length - 1].d.getTime();
  const pad = Math.max(30 * DAY, (max - min) * 0.12);
  const lo = min - pad;
  const hi = max + pad;
  const pos = (ms: number) => ((ms - lo) / (hi - lo)) * 100;

  const months: Date[] = [];
  const cursor = new Date(lo);
  cursor.setUTCDate(1);
  cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  while (cursor.getTime() < hi) {
    months.push(new Date(cursor));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  const labelEvery = Math.max(1, Math.ceil(months.length / 8));

  return (
    <div className="relative w-full select-none" style={{ height: HEIGHTS[1] + AXIS + 96 }}>
      {/* baseline */}
      <div className="absolute inset-x-0 border-t border-rule" style={{ bottom: AXIS }} />
      {/* month ticks */}
      {months.map((m, i) => (
        <div
          key={m.toISOString()}
          className="absolute flex flex-col items-start"
          style={{ left: `${pos(m.getTime())}%`, bottom: 0, height: AXIS }}
        >
          <span className="h-2 border-l border-rule" />
          {i % labelEvery === 0 && <span className="label mt-2 -translate-x-1/2 text-ink-3">{formatMonth(m)}</span>}
        </div>
      ))}
      {/* triggers */}
      {items.map(({ t, d }, i) => {
        const x = pos(d.getTime());
        const flip = x > 62;
        const selected = t.id === selectedId;
        const h = HEIGHTS[i % 2];
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onSelect?.(t.id)}
            aria-pressed={selected}
            className={cn(
              "group absolute flex w-64 flex-col text-left focus-visible:outline-offset-4",
              flip ? "items-end text-right" : "items-start",
            )}
            style={{
              left: `${x}%`,
              bottom: AXIS,
              height: h + 96,
              transform: flip ? "translateX(-100%)" : undefined,
            }}
          >
            <span className={cn("flex flex-col gap-1", flip ? "items-end pr-3" : "pl-3")}>
              <time
                dateTime={d.toISOString()}
                className={cn("font-serif text-title font-medium leading-none", selected ? "text-accent" : "text-ink")}
              >
                {formatDate(d)}
              </time>
              <span className="text-body font-semibold leading-snug">{t.magnitude_text}</span>
              <span className="label">{TRIGGER_LABEL[t.type]}</span>
            </span>
            <span
              aria-hidden
              className={cn(
                "mt-2 flex-1",
                flip ? "border-r" : "border-l",
                selected ? "border-accent border-r-2 border-l-2" : "border-rule group-hover:border-accent",
              )}
            />
            <span
              aria-hidden
              className={cn(
                "absolute -bottom-[6px] size-3 rounded-full",
                flip ? "-right-[6px]" : "-left-[6px]",
                selected ? "bg-accent" : "bg-ink-2 group-hover:bg-accent",
              )}
            />
          </button>
        );
      })}
    </div>
  );
}
