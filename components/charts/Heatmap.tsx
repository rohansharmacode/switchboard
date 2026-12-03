"use client";

import { useState } from "react";
import { ChartTable, ChartTooltip, nf } from "./core";

/**
 * Rows by columns grid of counts. Sequential single hue: the cell mixes the
 * colour into the surface by value, so it follows the theme. Zero cells stay
 * the surface. Hover or focus a cell for its tooltip.
 */
export function Heatmap({
  title,
  rows,
  cols,
  values,
  color = "var(--accent)",
  format = (n) => nf.format(n),
}: {
  title: string;
  rows: { key: string; label: string }[];
  /** title is the full name for tooltips and screen readers; label is the short axis text. */
  cols: { key: string; label: string; title?: string }[];
  /** values[row][col] */
  values: number[][];
  color?: string;
  format?: (n: number) => string;
}) {
  const [hover, setHover] = useState<{ r: number; c: number; x: number; y: number } | null>(null);
  const max = Math.max(1, ...values.flat());
  return (
    <div className="relative overflow-x-auto">
      <div
        role="img"
        aria-label={title}
        className="grid min-w-fit gap-[2px]"
        style={{ gridTemplateColumns: `minmax(96px,max-content) repeat(${cols.length}, minmax(28px,1fr))` }}
      >
        <span />
        {cols.map((c) => (
          <span key={c.key} title={c.title} className="num truncate px-0.5 text-center font-mono text-micro text-ink-3">
            {c.label}
          </span>
        ))}
        {rows.map((r, ri) => (
          <div key={r.key} className="contents">
            <span className="truncate pr-2 text-label text-ink-2">{r.label}</span>
            {cols.map((c, ci) => {
              const v = values[ri]?.[ci] ?? 0;
              const pct = v > 0 ? 18 + Math.round((v / max) * 82) : 0;
              return (
                <span
                  key={c.key}
                  tabIndex={0}
                  aria-label={`${r.label}, ${c.title ?? c.label}: ${format(v)}`}
                  onPointerEnter={(e) => {
                    const el = e.currentTarget;
                    setHover({ r: ri, c: ci, x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop });
                  }}
                  onPointerLeave={() => setHover(null)}
                  onFocus={(e) => {
                    const el = e.currentTarget;
                    setHover({ r: ri, c: ci, x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop });
                  }}
                  onBlur={() => setHover(null)}
                  className="h-7 rounded-[3px] border border-rule-faint outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  style={{ background: pct ? `color-mix(in oklab, ${color} ${pct}%, var(--paper))` : "var(--paper)" }}
                />
              );
            })}
          </div>
        ))}
      </div>
      {hover && (
        <ChartTooltip
          x={hover.x}
          y={hover.y}
          title={cols[hover.c].title ?? cols[hover.c].label}
          rows={[{ label: rows[hover.r].label, value: format(values[hover.r]?.[hover.c] ?? 0), color }]}
        />
      )}
      <ChartTable
        title={title}
        rows={rows.flatMap((r, ri) => cols.map((c, ci) => ({ label: `${r.label}, ${c.title ?? c.label}`, value: format(values[ri]?.[ci] ?? 0) })))}
      />
    </div>
  );
}
