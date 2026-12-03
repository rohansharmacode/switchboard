"use client";

import { useState } from "react";
import { ChartTable, ChartTooltip, nf, useWidth, type Datum } from "./core";

const ROW = 26;
const GAP = 8;
const LABEL_W = 132;
const VALUE_W = 44;
const COL_GAP = 2;
const AXIS_H = 22;

/**
 * Bar chart in SVG. Horizontal (default) for ranked categories with long
 * names; vertical for ordered bins such as a histogram. One colour unless a
 * datum names its own. Hover or focus a bar for its tooltip.
 */
export function BarChart({
  title,
  data,
  orientation = "horizontal",
  color = "var(--accent)",
  format = (n) => nf.format(n),
  height = 168,
  xLabel,
}: {
  title: string;
  data: Datum[];
  orientation?: "horizontal" | "vertical";
  color?: string;
  format?: (n: number) => string;
  /** Plot height for vertical bars. */
  height?: number;
  /** Axis caption under vertical bars. */
  xLabel?: string;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const table = <ChartTable title={title} rows={data.map((d) => ({ label: d.label, value: format(d.value) }))} />;

  if (orientation === "horizontal") {
    const plotW = Math.max(40, width - LABEL_W - VALUE_W);
    const h = data.length * (ROW + GAP) - GAP;
    const active = hover !== null ? data[hover] : null;
    return (
      <div ref={ref} className="relative w-full">
        <svg width={width} height={h} role="img" aria-label={title} className="block overflow-visible">
          {data.map((d, i) => {
            const y = i * (ROW + GAP);
            const w = Math.max(d.value > 0 ? 3 : 0, (d.value / max) * plotW);
            return (
              <g
                key={d.key}
                tabIndex={0}
                aria-label={`${d.label}: ${format(d.value)}`}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="outline-none"
              >
                <rect x={0} y={y} width={width} height={ROW} fill={hover === i ? "var(--paper-2)" : "transparent"} />
                <text x={0} y={y + ROW / 2} dominantBaseline="central" className="fill-ink-2 text-label">
                  {d.label.length > 18 ? `${d.label.slice(0, 17)}...` : d.label}
                </text>
                <rect x={LABEL_W} y={y + 5} width={plotW} height={ROW - 10} rx={2} fill="var(--rule-faint)" />
                <rect
                  x={LABEL_W}
                  y={y + 5}
                  width={w}
                  height={ROW - 10}
                  rx={2}
                  fill={d.color ?? color}
                  className="motion-safe:transition-[width] motion-safe:duration-300"
                />
                <text x={width} y={y + ROW / 2} dominantBaseline="central" textAnchor="end" className="num fill-ink font-mono text-label font-semibold">
                  {format(d.value)}
                </text>
              </g>
            );
          })}
        </svg>
        {active && hover !== null && (
          <ChartTooltip
            x={LABEL_W + Math.min(plotW, (active.value / max) * plotW) / 2}
            y={hover * (ROW + GAP) + 4}
            title={title}
            rows={[{ label: active.label, value: format(active.value), color: active.color ?? color }]}
          />
        )}
        {table}
      </div>
    );
  }

  const n = Math.max(1, data.length);
  const bw = (width - COL_GAP * (n - 1)) / n;
  const plotH = height - AXIS_H;
  const top = 12; // headroom for the top tick label
  const scale = (v: number) => (v / max) * (plotH - top);
  const ticks = [...new Set([0, Math.ceil(max / 2), max])];
  const active = hover !== null ? data[hover] : null;
  return (
    <div ref={ref} className="relative w-full">
      <svg width={width} height={height} role="img" aria-label={title} className="block overflow-visible">
        {ticks.map((t) => {
          const y = plotH - scale(t);
          return (
            <g key={t} aria-hidden>
              <line x1={0} x2={width} y1={y} y2={y} stroke="var(--rule-faint)" />
              <text x={0} y={y - 4} className="num fill-ink-3 font-mono text-micro">
                {format(t)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const x = i * (bw + COL_GAP);
          const h = d.value > 0 ? Math.max(3, scale(d.value)) : 0;
          return (
            <g
              key={d.key}
              tabIndex={0}
              aria-label={`${d.label}: ${format(d.value)}`}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="outline-none"
            >
              <rect x={x} y={0} width={bw} height={plotH} fill={hover === i ? "var(--paper-2)" : "transparent"} />
              <rect
                x={x}
                y={plotH - h}
                width={bw}
                height={h}
                rx={2}
                fill={d.color ?? color}
                className="motion-safe:transition-[height,y] motion-safe:duration-300"
              />
              <text x={x + bw / 2} y={height - 6} textAnchor="middle" className="num fill-ink-3 font-mono text-micro" aria-hidden>
                {d.label}
              </text>
            </g>
          );
        })}
        <line x1={0} x2={width} y1={plotH} y2={plotH} stroke="var(--rule)" aria-hidden />
      </svg>
      {active && hover !== null && (
        <ChartTooltip
          x={hover * (bw + COL_GAP) + bw / 2}
          y={plotH - scale(active.value)}
          title={xLabel ?? title}
          rows={[{ label: active.label, value: format(active.value), color: active.color ?? color }]}
        />
      )}
      {table}
    </div>
  );
}
