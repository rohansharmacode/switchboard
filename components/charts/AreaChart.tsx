"use client";

import { useState, type PointerEvent } from "react";
import { ChartTable, ChartTooltip, nf, useWidth } from "./core";

export type AreaPoint = { x: number; y: number; label?: string };

const PAD_L = 44;
const PAD_B = 22;
const PAD_T = 8;

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

/**
 * Single series area over time: 2px line, faint fill, recessive grid,
 * crosshair and tooltip on hover. x is a time in ms. step draws a staircase,
 * for values that change only at events (a balance, a running count).
 */
export function AreaChart({
  title,
  points,
  color = "var(--accent)",
  height = 200,
  step = false,
  formatY = (n) => nf.format(n),
  formatX = (ms) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
  seriesLabel,
}: {
  title: string;
  points: AreaPoint[];
  color?: string;
  height?: number;
  step?: boolean;
  formatY?: (n: number) => string;
  formatX?: (ms: number) => string;
  seriesLabel?: string;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const pts = [...points].sort((a, b) => a.x - b.x);
  const plotW = Math.max(40, width - PAD_L - 4);
  const plotH = height - PAD_B - PAD_T;
  const minX = pts[0]?.x ?? 0;
  const maxX = pts[pts.length - 1]?.x ?? 1;
  const spanX = Math.max(1, maxX - minX);
  const minY = Math.min(0, ...pts.map((p) => p.y));
  const maxY = niceMax(Math.max(...pts.map((p) => p.y), 0));
  const sx = (x: number) => PAD_L + (pts.length === 1 ? plotW / 2 : ((x - minX) / spanX) * plotW);
  const sy = (y: number) => PAD_T + plotH - ((y - minY) / (maxY - minY || 1)) * plotH;

  let line = "";
  pts.forEach((p, i) => {
    const X = sx(p.x);
    const Y = sy(p.y);
    if (i === 0) line += `M${X},${Y}`;
    else line += step ? `H${X}V${Y}` : `L${X},${Y}`;
  });
  const base = sy(Math.max(0, minY));
  const area = pts.length ? `${line}V${base}H${sx(pts[0].x)}Z` : "";
  const ticks = [...new Set([0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(minY + (maxY - minY) * t)))];
  const xTicks = pts.length > 1 ? [pts[0], pts[Math.floor((pts.length - 1) / 2)], pts[pts.length - 1]] : pts;

  function onMove(e: PointerEvent<SVGSVGElement>) {
    if (!pts.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    let best = 0;
    for (let i = 1; i < pts.length; i++) if (Math.abs(sx(pts[i].x) - x) < Math.abs(sx(pts[best].x) - x)) best = i;
    setHover(best);
  }

  const active = hover !== null ? pts[hover] : null;
  return (
    <div ref={ref} className="relative w-full">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={title}
        className="block touch-none"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t} aria-hidden>
            <line x1={PAD_L} x2={PAD_L + plotW} y1={sy(t)} y2={sy(t)} stroke="var(--rule-faint)" />
            <text x={PAD_L - 6} y={sy(t)} textAnchor="end" dominantBaseline="central" className="num fill-ink-3 font-mono text-micro">
              {formatY(t)}
            </text>
          </g>
        ))}
        {xTicks.map((p, i) => (
          <text
            key={`${p.x}-${i}`}
            x={sx(p.x)}
            y={height - 4}
            textAnchor={i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"}
            className="num fill-ink-3 font-mono text-micro"
            aria-hidden
          >
            {formatX(p.x)}
          </text>
        ))}
        <path d={area} fill={color} fillOpacity={0.12} />
        <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
        {active && (
          <g aria-hidden>
            <line x1={sx(active.x)} x2={sx(active.x)} y1={PAD_T} y2={PAD_T + plotH} stroke="var(--rule)" />
            <circle cx={sx(active.x)} cy={sy(active.y)} r={4.5} fill={color} stroke="var(--paper)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {active && (
        <ChartTooltip
          x={sx(active.x)}
          y={sy(active.y)}
          title={formatX(active.x)}
          rows={[{ label: active.label ?? seriesLabel ?? title, value: formatY(active.y), color }]}
        />
      )}
      <ChartTable title={title} rows={pts.map((p, i) => ({ label: `${formatX(p.x)} ${i + 1}`, value: formatY(p.y) }))} />
    </div>
  );
}
