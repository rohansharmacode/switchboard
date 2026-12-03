"use client";

import { useState } from "react";
import { ChartTable, ChartTooltip, Legend, nf, seriesColor, type Datum } from "./core";

const SIZE = 148;
const STROKE = 18;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;
const GAP = 2; // surface gap between segments, in px of arc

/**
 * Donut with a centre total and a legend. Segments are arcs on one circle,
 * separated by a 2px surface gap. Hover or focus a segment for its tooltip.
 */
export function Donut({
  title,
  data,
  centerLabel,
  centerValue,
  format = (n) => nf.format(n),
  legend = true,
}: {
  title: string;
  data: Datum[];
  centerLabel?: string;
  /** Defaults to the sum of the data. */
  centerValue?: string;
  format?: (n: number) => string;
  legend?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const items = data.filter((d) => d.value > 0);
  const total = items.reduce((s, d) => s + d.value, 0);
  const colored = items.map((d, i) => ({ ...d, color: d.color ?? seriesColor(i) }));
  const pct = (v: number) => (total > 0 ? Math.round((v / total) * 100) : 0);

  const lens = colored.map((d) => (total > 0 ? (d.value / total) * C : 0));
  const arcs = colored.map((d, i) => ({
    ...d,
    start: lens.slice(0, i).reduce((s, l) => s + l, 0),
    len: Math.max(0, lens[i] - (colored.length > 1 ? GAP : 0)),
  }));
  const active = hover !== null ? arcs[hover] : null;
  const mid = active ? active.start + active.len / 2 : 0;
  const angle = (mid / C) * 2 * Math.PI - Math.PI / 2;
  const tipX = SIZE / 2 + Math.cos(angle) * R;
  const tipY = SIZE / 2 + Math.sin(angle) * R;

  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={title} className="-rotate-90">
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="var(--rule-faint)" strokeWidth={STROKE} />
          {arcs.map((a, i) => (
            <circle
              key={a.key}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke={a.color}
              strokeWidth={hover === i ? STROKE + 4 : STROKE}
              strokeDasharray={`${a.len} ${C - a.len}`}
              strokeDashoffset={-a.start}
              tabIndex={0}
              aria-label={`${a.label}: ${format(a.value)}, ${pct(a.value)}%`}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="cursor-default outline-none motion-safe:transition-[stroke-width] motion-safe:duration-150"
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="num font-mono text-title leading-none font-semibold text-ink">{centerValue ?? format(total)}</span>
          {centerLabel && <span className="mt-1 max-w-[90px] font-mono text-micro tracking-wide text-ink-3 uppercase">{centerLabel}</span>}
        </div>
        {active && (
          <ChartTooltip
            x={tipX}
            y={tipY}
            title={title}
            rows={[{ label: active.label, value: `${format(active.value)} (${pct(active.value)}%)`, color: active.color }]}
          />
        )}
      </div>
      {legend && (
        <div className="min-w-40 flex-1">
          <Legend items={colored} format={(n) => `${format(n)}  ${pct(n)}%`} />
        </div>
      )}
      <ChartTable title={title} rows={colored.map((d) => ({ label: d.label, value: `${format(d.value)} (${pct(d.value)}%)` }))} />
    </div>
  );
}
