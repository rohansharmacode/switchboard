"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import type { Competitor, Trigger } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";
import { formatDate, formatMonth, formatShort } from "./format";
import { Initials, Kbd, TRIGGER_META, TriggerPill } from "./meta";

export type TimelineItem = { trigger: Trigger; competitor: Competitor; date: Date };

const DAY = 86_400_000;
const ZOOMS = [1, 1.5, 2, 3, 4];
const LANE_H = 76;
const AXIS_H = 40;
const t = copy.competitors.timeline;

type Hover = { id: string; x: number; y: number; align: "l" | "c" | "r" };

function range(items: TimelineItem[]) {
  const times = items.map((i) => i.date.getTime());
  const min = Math.min(...times);
  const max = Math.max(...times);
  const pad = Math.max(30 * DAY, (max - min) * 0.1);
  const lo = min - pad;
  const hi = max + pad;
  const months: Date[] = [];
  const cursor = new Date(lo);
  cursor.setUTCDate(1);
  cursor.setUTCHours(0, 0, 0, 0);
  cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  while (cursor.getTime() < hi) {
    months.push(new Date(cursor));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return { lo, hi, months };
}

type Props = {
  competitors: Competitor[];
  items: TimelineItem[];
  selectedId?: string;
  onSelect: (id: string) => void;
};

/** Swimlane timeline of switch triggers, one lane per competitor. Zoom, hover cards and arrow keys. */
export function TriggerTimeline({ competitors, items, selectedId, onSelect }: Props) {
  const [zoomIdx, setZoomIdx] = useState(0);
  const [hover, setHover] = useState<Hover | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const zoom = ZOOMS[zoomIdx];
  const { lo, hi, months } = useMemo(() => range(items), [items]);
  const pos = (ms: number) => ((ms - lo) / (hi - lo)) * 100;
  const labelEvery = Math.max(1, Math.ceil(months.length / (7 * zoom)));
  const selIndex = items.findIndex((i) => i.trigger.id === selectedId);
  const hovered = hover ? items.find((i) => i.trigger.id === hover.id) : undefined;

  useEffect(() => {
    if (!selectedId) return;
    buttons.current.get(selectedId)?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [zoomIdx, selectedId]);

  function showCard(id: string, el: HTMLElement) {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const a = wrap.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    const x = b.left + b.width / 2 - a.left;
    const align = x < 170 ? "l" : x > a.width - 170 ? "r" : "c";
    setHover({ id, x, y: b.top - a.top, align });
  }

  function go(index: number) {
    const next = items[Math.min(items.length - 1, Math.max(0, index))];
    if (!next) return;
    onSelect(next.trigger.id);
    const el = buttons.current.get(next.trigger.id);
    el?.focus();
  }

  function onKeyDown(e: KeyboardEvent) {
    const base = selIndex < 0 ? 0 : selIndex;
    const keys: Record<string, () => void> = {
      ArrowRight: () => go(base + 1),
      ArrowLeft: () => go(base - 1),
      Home: () => go(0),
      End: () => go(items.length - 1),
      "+": () => setZoomIdx((z) => Math.min(ZOOMS.length - 1, z + 1)),
      "=": () => setZoomIdx((z) => Math.min(ZOOMS.length - 1, z + 1)),
      "-": () => setZoomIdx((z) => Math.max(0, z - 1)),
      "0": () => setZoomIdx(0),
    };
    const fn = keys[e.key];
    if (!fn) return;
    e.preventDefault();
    fn();
  }

  return (
    <div ref={wrapRef} className="relative" onKeyDown={onKeyDown}>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rule-soft px-5 py-3">
        <div className="flex items-center gap-3">
          <h2 className="text-body font-semibold">{t.title}</h2>
          <span className="hidden items-center gap-1 text-label text-ink-3 lg:flex">
            <Kbd>&larr;</Kbd>
            <Kbd>&rarr;</Kbd>
            <span className="ml-1">{t.hint}</span>
          </span>
        </div>
        <div role="group" aria-label={t.zoomLabel} className="flex items-center rounded-box border border-rule-soft bg-paper">
          <button
            type="button"
            aria-label={t.zoomOut}
            disabled={zoomIdx === 0}
            onClick={() => setZoomIdx((z) => Math.max(0, z - 1))}
            className="grid size-9 place-items-center text-ink-2 hover:bg-paper-2 hover:text-ink disabled:opacity-35"
          >
            <Minus className="size-4" />
          </button>
          <span className="num w-14 border-x border-rule-soft text-center font-mono text-label text-ink-2" aria-live="polite">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label={t.zoomIn}
            disabled={zoomIdx === ZOOMS.length - 1}
            onClick={() => setZoomIdx((z) => Math.min(ZOOMS.length - 1, z + 1))}
            className="grid size-9 place-items-center text-ink-2 hover:bg-paper-2 hover:text-ink disabled:opacity-35"
          >
            <Plus className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoomIdx(0)}
            className="flex h-9 items-center gap-1.5 border-l border-rule-soft px-3 text-label font-medium text-ink-2 hover:bg-paper-2 hover:text-ink"
          >
            <Maximize2 aria-hidden className="size-3.5" />
            {t.zoomFit}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(150px,210px)_1fr]">
        {/* Lane labels */}
        <div className="border-r border-rule-soft bg-paper">
          {competitors.map((c) => (
            <div key={c.domain} className="flex items-center gap-3 border-b border-rule-soft px-5" style={{ height: LANE_H }}>
              <Initials name={c.name} size="sm" />
              <div className="min-w-0">
                <div className="truncate text-small font-semibold">{c.name}</div>
                <div className="truncate font-mono text-[0.6875rem] text-ink-3">{c.domain}</div>
              </div>
              <span className="num ml-auto font-mono text-label text-ink-3">{c.history_available ? c.triggers.length : ""}</span>
            </div>
          ))}
          <div style={{ height: AXIS_H }} />
        </div>

        {/* Track */}
        <div className="overflow-x-auto overflow-y-hidden" onScroll={() => setHover(null)}>
          <div
            className="relative"
            style={{
              width: `${zoom * 100}%`,
              minWidth: "100%",
              backgroundImage: "radial-gradient(var(--rule-soft) 1px, transparent 1px)",
              backgroundSize: "16px 16px",
            }}
          >
            {months.map((m) => (
              <div
                key={`g${m.toISOString()}`}
                aria-hidden
                className="absolute top-0 border-l border-dashed border-rule-soft"
                style={{ left: `${pos(m.getTime())}%`, bottom: AXIS_H }}
              />
            ))}

            {competitors.map((c) => (
              <div key={c.domain} className="relative border-b border-rule-soft" style={{ height: LANE_H }}>
                {c.history_available ? (
                  <div aria-hidden className="absolute inset-x-0 top-1/2 border-t border-rule" />
                ) : (
                  <div
                    className="absolute inset-x-3 inset-y-4 grid place-items-center rounded-box border border-dashed border-rule bg-paper/80"
                    style={{ backgroundImage: "repeating-linear-gradient(135deg, transparent 0 7px, var(--rule-soft) 7px 8px)" }}
                  >
                    <span className="rounded-full bg-paper px-2.5 py-0.5 font-mono text-label text-ink-3">{t.noHistoryLane}</span>
                  </div>
                )}
                {items
                  .filter((i) => i.competitor.domain === c.domain)
                  .map((i) => {
                    const id = i.trigger.id;
                    const m = TRIGGER_META[i.trigger.type];
                    const Icon = m.icon;
                    const selected = id === selectedId;
                    const focusable = selected || (selIndex < 0 && items[0]?.trigger.id === id);
                    return (
                      <button
                        key={id}
                        ref={(el) => {
                          if (el) buttons.current.set(id, el);
                          else buttons.current.delete(id);
                        }}
                        type="button"
                        tabIndex={focusable ? 0 : -1}
                        aria-pressed={selected}
                        aria-label={`${c.name}: ${copy.competitors.triggerTypes[i.trigger.type]}, ${i.trigger.magnitude_text}, ${formatDate(i.date)}`}
                        onClick={() => onSelect(id)}
                        onMouseEnter={(e) => showCard(id, e.currentTarget)}
                        onMouseLeave={() => setHover(null)}
                        onFocus={(e) => showCard(id, e.currentTarget)}
                        onBlur={() => setHover(null)}
                        className="group absolute top-1/2 z-10 flex -translate-x-[18px] -translate-y-1/2 items-center gap-2 rounded-box focus-visible:outline-offset-4"
                        style={{ left: `${pos(i.date.getTime())}%` }}
                      >
                        <span
                          className={cn(
                            "grid size-9 place-items-center rounded-box border transition-[transform,box-shadow] duration-150 ease-out",
                            selected ? cn(m.solid, "ring-4", m.ring) : cn(m.soft, "bg-paper group-hover:scale-110"),
                          )}
                        >
                          <Icon aria-hidden className="size-4" />
                        </span>
                        <span
                          className={cn(
                            "rounded-[5px] bg-paper/90 px-1 font-mono text-label whitespace-nowrap",
                            selected ? "font-semibold text-ink" : "text-ink-3 group-hover:text-ink",
                          )}
                        >
                          {formatShort(i.date)}
                        </span>
                      </button>
                    );
                  })}
              </div>
            ))}

            <div className="relative" style={{ height: AXIS_H }}>
              {months.map((m, idx) => (
                <div key={m.toISOString()} className="absolute top-0 flex flex-col" style={{ left: `${pos(m.getTime())}%` }}>
                  <span aria-hidden className="h-1.5 border-l border-rule" />
                  {idx % labelEvery === 0 && (
                    <span className="mt-1 -translate-x-1/2 font-mono text-[0.6875rem] whitespace-nowrap text-ink-3">
                      {formatMonth(m)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {hover && hovered && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-30 w-80 rounded-card border border-rule-soft bg-paper p-4"
          style={{
            left: hover.x,
            top: hover.y - 10,
            transform: `translate(${hover.align === "l" ? "-24px" : hover.align === "r" ? "calc(-100% + 24px)" : "-50%"}, -100%)`,
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <TriggerPill type={hovered.trigger.type} />
            <span className="font-mono text-label text-ink-3">{hovered.competitor.name}</span>
          </div>
          <p className="mt-2.5 text-small leading-snug font-semibold">{hovered.trigger.magnitude_text}</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-rule-soft pt-3 font-mono text-label">
            <dt className="text-ink-3">{t.effective}</dt>
            <dd className="text-ink">{hovered.trigger.effective_date ? formatDate(hovered.trigger.effective_date) : formatDate(hovered.date)}</dd>
            <dt className="text-ink-3">{t.capturedRange}</dt>
            <dd className="text-ink">
              {formatShort(hovered.trigger.before_acquired_at)} &rarr; {formatDate(hovered.trigger.after_acquired_at)}
            </dd>
          </dl>
          <p className="mt-3 text-label text-ink-3">{t.inspect}</p>
        </div>
      )}
    </div>
  );
}
