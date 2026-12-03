"use client";
// Wallet chart kit. Local until components/charts lands; same shapes so the swap stays small.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const nf = new Intl.NumberFormat("en-US");

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Hairline panel with a title row. */
export function Panel({
  title,
  sub,
  aside,
  children,
  className,
  bodyClassName,
  id,
}: {
  title: ReactNode;
  sub?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col rounded-card border border-rule-soft bg-paper", className)}>
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-rule-soft px-5 py-3">
        <div className="flex min-w-0 flex-col">
          <h2 id={id} className="text-small font-semibold text-ink">
            {title}
          </h2>
          {sub && <p className="text-label text-ink-3">{sub}</p>}
        </div>
        {aside}
      </header>
      <div className={cn("min-w-0 flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Progress ring for a 0 to 1 share. */
export function Ring({ value, color = "var(--accent)", size = 44 }: { value: number; color?: string; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="shrink-0 -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--rule-soft)" strokeWidth={4} />
      {v > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={4}
          strokeDasharray={`${c * v} ${c}`}
        />
      )}
    </svg>
  );
}

/** One KPI: label, big number, sub line, optional visual on the right. */
export function KpiTile({
  label,
  value,
  sub,
  visual,
  tone,
  tip,
}: {
  label: string;
  value: string;
  sub?: ReactNode;
  visual?: ReactNode;
  tone?: string;
  tip?: string;
}) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-3 rounded-card border border-rule-soft bg-paper px-5 py-4" title={tip}>
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="mono-label flex items-center gap-2">
          {tone && <span aria-hidden className="size-2 shrink-0" style={{ background: tone }} />}
          {label}
        </span>
        <span className="num font-mono text-title leading-none font-medium text-ink">{value}</span>
        {sub && <span className="text-label text-ink-3">{sub}</span>}
      </div>
      {visual}
    </div>
  );
}

// Area chart of a step series, with a crosshair and tooltip.

export interface AreaPoint {
  y: number;
  marker?: boolean;
}

function niceMax(v: number) {
  if (v <= 0) return 10;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
}

export function StepArea({
  start,
  points,
  height = 240,
  tooltip,
  label,
  axisStart,
  axisEnd,
}: {
  start: number;
  points: AreaPoint[];
  height?: number;
  tooltip: (i: number) => ReactNode;
  label: string;
  axisStart?: ReactNode;
  axisEnd?: ReactNode;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 48;
  const padR = 12;
  const padT = 12;
  const padB = 8;
  const w = Math.max(0, width - padL - padR);
  const h = height - padT - padB;
  const ys = [start, ...points.map((p) => p.y)];
  const max = niceMax(Math.max(...ys));
  const n = points.length;
  const x = (i: number) => padL + (n === 0 ? 0 : (i / n) * w);
  const y = (v: number) => padT + h - (Math.max(0, v) / max) * h;

  // Step after: hold the previous value until the row, then move.
  let line = `M${x(0)},${y(start)}`;
  let prev = start;
  points.forEach((p, k) => {
    line += ` H${x(k + 1)}`;
    if (p.y !== prev) line += ` V${y(p.y)}`;
    prev = p.y;
  });
  const area = `${line} V${y(0)} H${x(0)} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = Math.round((px / Math.max(1, r.width)) * n) - 1;
    setHover(Math.max(0, Math.min(n - 1, i)));
  }

  const hx = hover !== null ? x(hover + 1) : 0;
  return (
    <div ref={ref} className="relative w-full" style={{ height: height + 22 }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={label} className="block overflow-visible">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={padL + w} y1={y(t)} y2={y(t)} stroke="var(--rule-faint)" strokeWidth={1} />
              <text x={padL - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-3 font-mono text-[11px]">
                {nf.format(t)}
              </text>
            </g>
          ))}
          <path d={area} fill="var(--accent)" fillOpacity={0.1} />
          <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" />
          {points.map((p, k) =>
            p.marker ? (
              <rect
                key={k}
                x={x(k + 1) - 4}
                y={y(p.y) - 4}
                width={8}
                height={8}
                fill="var(--src-creem)"
                stroke="var(--paper)"
                strokeWidth={2}
              />
            ) : null,
          )}
          {hover !== null && (
            <g pointerEvents="none">
              <line x1={hx} x2={hx} y1={padT} y2={padT + h} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
              <circle cx={hx} cy={y(points[hover].y)} r={5} fill="var(--accent)" stroke="var(--paper)" strokeWidth={2} />
            </g>
          )}
          <rect
            x={padL}
            y={0}
            width={w}
            height={height}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
      )}
      <div className="flex justify-between font-mono text-[11px] text-ink-3" style={{ paddingLeft: padL, paddingRight: padR }}>
        <span>{axisStart}</span>
        <span>{axisEnd}</span>
      </div>
      {hover !== null && (
        <div
          role="tooltip"
          className="pointer-events-none absolute top-2 z-10 min-w-[200px] rounded-box border border-ink bg-ink px-3 py-2 text-label text-paper"
          style={hx > width / 2 ? { right: width - hx + 12 } : { left: hx + 12 }}
        >
          {tooltip(hover)}
        </div>
      )}
    </div>
  );
}

// Donut with a 2px surface gap between segments.

export interface Slice {
  key: string;
  value: number;
  color: string;
}

export function Donut({
  slices,
  size = 176,
  thickness = 22,
  center,
  active,
  onActive,
  label,
}: {
  slices: Slice[];
  size?: number;
  thickness?: number;
  center?: ReactNode;
  active?: string | null;
  onActive?: (k: string | null) => void;
  label: string;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--rule-faint)" strokeWidth={thickness} />
        {total > 0 &&
          slices.map((s) => {
            const len = (s.value / total) * c;
            const gap = slices.length > 1 ? Math.min(2, len / 2) : 0;
            const el = (
              <circle
                key={s.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={active === s.key ? thickness + 4 : thickness}
                strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
                strokeDashoffset={-offset}
                opacity={active && active !== s.key ? 0.35 : 1}
                onPointerEnter={() => onActive?.(s.key)}
                onPointerLeave={() => onActive?.(null)}
                className="transition-opacity"
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      {center && <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">{center}</div>}
    </div>
  );
}

// Horizontal bars, one series, value labels at the bar end.

export function HBars({
  rows,
  label,
}: {
  rows: { key: string; label: string; code?: string; value: number }[];
  label: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const [hover, setHover] = useState<string | null>(null);
  return (
    <ul aria-label={label} className="flex flex-col gap-2.5 px-5 py-4">
      {rows.map((r) => (
        <li
          key={r.key}
          className="grid grid-cols-[minmax(0,11rem)_1fr] items-center gap-4"
          onPointerEnter={() => setHover(r.key)}
          onPointerLeave={() => setHover(null)}
        >
          <span className="truncate text-small text-ink-2" title={r.code}>
            {r.label}
          </span>
          <span className="flex h-7 items-center gap-2">
            <span
              className="h-full transition-opacity"
              style={{
                width: `${(r.value / max) * 85}%`,
                minWidth: 2,
                background: "var(--accent)",
                opacity: hover && hover !== r.key ? 0.4 : 1,
              }}
            />
            <span className="num font-mono text-small font-semibold text-ink">{nf.format(r.value)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
