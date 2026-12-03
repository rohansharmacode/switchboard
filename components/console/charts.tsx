"use client";

/*
  Console chart kit: hand-written SVG, themed only through CSS variables, so
  dark and light both come from app/globals.css. Thin marks, recessive grid,
  a hover layer on every plot, and a text alternative on every chart.
  Motion is a single draw-in that prefers-reduced-motion turns off.
*/
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

const nf = new Intl.NumberFormat("en-US");

/** Categorical slots in fixed order. Never cycled: callers fold extra series first. */
export const VIZ = ["var(--viz-1)", "var(--viz-2)", "var(--viz-3)", "var(--viz-4)", "var(--viz-5)", "var(--viz-6)"] as const;
export const SEQ = ["var(--seq-0)", "var(--seq-1)", "var(--seq-2)", "var(--seq-3)", "var(--seq-4)", "var(--seq-5)"] as const;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Floating tooltip inside a relative chart box. */
function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const left = Math.min(Math.max(x, 80), Math.max(width - 80, 80));
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 min-w-[9rem] -translate-x-1/2 -translate-y-full rounded-box border border-rule bg-paper px-3 py-2 text-label shadow-[var(--shadow-pop)]"
      style={{ left, top: y - 10 }}
    >
      {children}
    </div>
  );
}

export function TipRow({ color, label, value }: { color?: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 whitespace-nowrap">
      {color && <span aria-hidden className="size-2 rounded-[2px]" style={{ background: color }} />}
      <span className="text-ink-2">{label}</span>
      <span className="num ml-auto pl-3 font-mono font-semibold text-ink">{value}</span>
    </div>
  );
}

/* Sparkline: one series, no axes, last point marked. For KPI tiles. */

export function Sparkline({ values, className, color = "var(--accent)" }: { values: number[]; className?: string; color?: string }) {
  if (values.length < 2) return null;
  const w = 96;
  const h = 32;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (w - 4) + 2, h - 3 - ((v - min) / span) * (h - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-8 w-24 overflow-visible", className)} aria-hidden>
      <path d={`${d}L${lx},${h}L2,${h}Z`} fill={color} opacity={0.12} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={lx} cy={ly} r={2.5} fill={color} />
    </svg>
  );
}

/* Ring: part of a whole, for KPI tiles. */

export function Ring({ value, total, color = "var(--accent)", size = 40 }: { value: number; total: number; color?: string; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const share = total > 0 ? Math.min(value / total, 1) : 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--viz-track)" strokeWidth={4} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={4}
        strokeLinecap="round"
        strokeDasharray={`${share * c} ${c}`}
        className="sb-draw"
      />
    </svg>
  );
}

/** Small horizontal share bars for KPI tiles: one row per category. */
export function MiniBars({ items }: { items: { label: string; value: number; color: string }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="flex w-24 flex-col gap-1" aria-hidden>
      {items.map((i) => (
        <span key={i.label} className="h-1.5 rounded-full bg-viz-track">
          <span className="block h-full rounded-full" style={{ width: `${(i.value / max) * 100}%`, background: i.color }} />
        </span>
      ))}
    </div>
  );
}

/* Area chart with crosshair tooltip. */

export type AreaPoint = { y: number; tip: ReactNode };

export function AreaChart({
  points,
  height = 220,
  ariaLabel,
  formatY = (v) => nf.format(v),
  xLabels,
  color = "var(--viz-1)",
}: {
  points: AreaPoint[];
  height?: number;
  ariaLabel: string;
  formatY?: (v: number) => string;
  /** Labels for the first and last point. */
  xLabels?: [string, string];
  color?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 44, r: 12, t: 12, b: 26 };
  const iw = Math.max(width - pad.l - pad.r, 10);
  const ih = height - pad.t - pad.b;
  const ys = points.map((p) => p.y);
  const lo = Math.min(0, ...ys);
  const hiRaw = Math.max(1, ...ys);
  const step = niceStep((hiRaw - lo) / 4);
  const hi = Math.ceil(hiRaw / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  const x = (i: number) => pad.l + (points.length > 1 ? (i / (points.length - 1)) * iw : iw / 2);
  const y = (v: number) => pad.t + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join("");
  const area = points.length ? `${line}L${x(points.length - 1)},${y(lo)}L${x(0)},${y(lo)}Z` : "";

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientX - box.left) / box.width;
    setHover(Math.round(rel * (points.length - 1)));
  };

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={pad.l + iw} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={pad.l - 8} y={y(t)} dy="0.35em" textAnchor="end" className="fill-ink-3 font-mono text-[11px]">
                {formatY(t)}
              </text>
            </g>
          ))}
          <path d={area} fill={color} opacity={0.14} />
          <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="sb-draw" />
          {xLabels && (
            <>
              <text x={pad.l} y={height - 6} className="fill-ink-3 font-mono text-[11px]">
                {xLabels[0]}
              </text>
              <text x={pad.l + iw} y={height - 6} textAnchor="end" className="fill-ink-3 font-mono text-[11px]">
                {xLabels[1]}
              </text>
            </>
          )}
          {hover !== null && points[hover] && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--rule)" strokeWidth={1} />
              <circle cx={x(hover)} cy={y(points[hover].y)} r={4.5} fill={color} stroke="var(--paper)" strokeWidth={2} />
            </g>
          )}
          <rect
            x={pad.l}
            y={pad.t}
            width={iw}
            height={ih}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
      )}
      {hover !== null && points[hover] && (
        <Tooltip x={x(hover)} y={y(points[hover].y)} width={width}>
          {points[hover].tip}
        </Tooltip>
      )}
    </div>
  );
}

function niceStep(raw: number): number {
  if (raw <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}

/* Donut with hover and a legend that carries the numbers. */

export type DonutSlice = { key: string; label: string; value: number; color: string };

export function Donut({
  slices,
  centerValue,
  centerLabel,
  ariaLabel,
  size = 168,
}: {
  slices: DonutSlice[];
  centerValue: string;
  centerLabel: string;
  ariaLabel: string;
  size?: number;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const total = slices.reduce((n, s) => n + s.value, 0);
  const r = size / 2 - 10;
  const stroke = 18;
  const c = 2 * Math.PI * r;
  const gap = slices.filter((s) => s.value > 0).length > 1 ? 2 : 0;
  let acc = 0;
  const active = slices.find((s) => s.key === hover);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} role="img" aria-label={ariaLabel} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--viz-track)" strokeWidth={stroke} />
          {total > 0 &&
            slices.map((s) => {
              const len = (s.value / total) * c;
              const dash = Math.max(len - gap, 0.001);
              const off = -acc;
              acc += len;
              if (s.value === 0) return null;
              return (
                <circle
                  key={s.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={hover === s.key ? stroke + 4 : stroke}
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={off}
                  opacity={hover && hover !== s.key ? 0.35 : 1}
                  onPointerEnter={() => setHover(s.key)}
                  onPointerLeave={() => setHover(null)}
                  className="cursor-default transition-[opacity,stroke-width] duration-150"
                />
              );
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="num font-mono text-title font-semibold text-ink">
            {active ? nf.format(active.value) : centerValue}
          </span>
          <span className="max-w-[7rem] truncate text-label text-ink-3">{active ? active.label : centerLabel}</span>
        </div>
      </div>
      <ul className="flex min-w-[12rem] flex-1 flex-col gap-1.5">
        {slices.map((s) => (
          <li
            key={s.key}
            onPointerEnter={() => setHover(s.key)}
            onPointerLeave={() => setHover(null)}
            className={cn(
              "grid grid-cols-[0.625rem_minmax(0,1fr)_auto_3rem] items-center gap-2 rounded-chip px-1.5 py-1 text-small",
              hover === s.key && "bg-paper-2",
            )}
          >
            <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: s.color }} />
            <span className="truncate text-ink-2">{s.label}</span>
            <span className="num font-mono font-semibold text-ink">{nf.format(s.value)}</span>
            <span className="num text-right font-mono text-label text-ink-3">
              {total > 0 ? `${Math.round((s.value / total) * 100)}%` : "-"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* Vertical bars with value labels and a hover tooltip. One series. */

export function BarChart({
  bars,
  height = 200,
  ariaLabel,
  color = "var(--viz-1)",
  tip,
}: {
  bars: { label: string; value: number; highlight?: boolean }[];
  height?: number;
  ariaLabel: string;
  color?: string;
  tip: (b: { label: string; value: number }) => ReactNode;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 8, r: 8, t: 22, b: 26 };
  const iw = Math.max(width - pad.l - pad.r, 10);
  const ih = height - pad.t - pad.b;
  const max = Math.max(1, ...bars.map((b) => b.value));
  const slot = iw / Math.max(bars.length, 1);
  const bw = Math.min(slot * 0.62, 56);
  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel}>
          <line x1={pad.l} x2={pad.l + iw} y1={pad.t + ih} y2={pad.t + ih} stroke="var(--rule)" />
          {bars.map((b, i) => {
            const h = (b.value / max) * ih;
            const bx = pad.l + slot * i + (slot - bw) / 2;
            const by = pad.t + ih - h;
            const r = Math.min(4, h / 2);
            return (
              <g key={b.label} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
                <rect x={pad.l + slot * i} y={pad.t} width={slot} height={ih} fill={hover === i ? "var(--paper-2)" : "transparent"} />
                {h > 0 && (
                  <path
                    d={`M${bx},${pad.t + ih}V${by + r}Q${bx},${by} ${bx + r},${by}H${bx + bw - r}Q${bx + bw},${by} ${bx + bw},${by + r}V${pad.t + ih}Z`}
                    fill={color}
                    opacity={b.highlight === false ? 0.45 : 1}
                  />
                )}
                <text x={bx + bw / 2} y={by - 6} textAnchor="middle" className="num fill-ink font-mono text-[12px] font-semibold">
                  {b.value}
                </text>
                <text x={bx + bw / 2} y={height - 7} textAnchor="middle" className="fill-ink-3 font-mono text-[11px]">
                  {b.label}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && bars[hover] && (
        <Tooltip x={pad.l + slot * hover + slot / 2} y={pad.t + ih - (bars[hover].value / max) * ih} width={width}>
          {tip(bars[hover])}
        </Tooltip>
      )}
    </div>
  );
}

/* Heatmap: sequential one-hue cells with the count printed in each. */

export function Heatmap({
  rows,
  cols,
  values,
  max,
  ariaLabel,
  cellTip,
}: {
  rows: { key: string; label: ReactNode }[];
  cols: { key: string; label: string }[];
  values: number[][];
  max: number;
  ariaLabel: string;
  cellTip: (r: number, c: number) => string;
}) {
  const step = (v: number) => (v === 0 ? 0 : Math.min(5, 1 + Math.floor((v / Math.max(max, 1)) * 4.999)));
  return (
    <div role="table" aria-label={ariaLabel} className="grid gap-1" style={{ gridTemplateColumns: `minmax(5.5rem,auto) repeat(${cols.length}, minmax(0,1fr))` }}>
      <span role="columnheader" />
      {cols.map((c) => (
        <span key={c.key} role="columnheader" title={c.label} className="truncate pb-1 text-center text-micro text-ink-3">
          {c.label}
        </span>
      ))}
      {rows.map((r, ri) => (
        <div key={r.key} role="row" className="contents">
          <span role="rowheader" className="flex items-center text-label text-ink-2">
            {r.label}
          </span>
          {cols.map((c, ci) => {
            const v = values[ri][ci];
            const s = step(v);
            return (
              <span
                key={c.key}
                role="cell"
                title={cellTip(ri, ci)}
                aria-label={cellTip(ri, ci)}
                className={cn(
                  "num grid h-8 place-items-center rounded-[4px] font-mono text-label transition-[outline] hover:outline hover:outline-2 hover:outline-offset-1 hover:outline-accent",
                  s >= 4 ? "font-semibold text-[var(--paper)]" : s === 0 ? "text-ink-3" : "text-ink",
                )}
                style={{ background: SEQ[s] }}
              >
                {v || ""}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
