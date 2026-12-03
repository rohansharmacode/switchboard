"use client";

import { useCallback, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";

/**
 * Categorical series colours, in fixed order. Never cycle: a fifth series
 * folds into "Other", which wears OTHER_COLOR. Order checked with the dataviz
 * validator so adjacent slots stay apart for colour-blind readers.
 */
export const CATEGORICAL = [
  "var(--src-keenable)",
  "var(--src-creem)",
  "var(--src-llm)",
  "var(--src-builtwith)",
] as const;
export const OTHER_COLOR = "var(--ink-3)";

/** Colour for slot i. Slots past the palette get the Other colour. */
export function seriesColor(i: number): string {
  return CATEGORICAL[i] ?? OTHER_COLOR;
}

export type Datum = {
  key: string;
  label: string;
  value: number;
  /** CSS colour, for example "var(--src-creem)". Defaults to the categorical slot. */
  color?: string;
};

/** Keep the top n - 1 items and fold the rest into one "Other" item. */
export function foldOther(data: Datum[], max = CATEGORICAL.length + 1): Datum[] {
  const sorted = [...data].sort((a, b) => b.value - a.value);
  if (sorted.length <= max) return sorted;
  const head = sorted.slice(0, max - 1);
  const rest = sorted.slice(max - 1).reduce((sum, d) => sum + d.value, 0);
  return [...head, { key: "__other", label: copy.charts.other, value: rest, color: OTHER_COLOR }];
}

export const nf = new Intl.NumberFormat("en-US");

/** Measure an element's content width. Returns a ref callback and the width. */
export function useWidth(initial = 480): [(el: HTMLElement | null) => void, number] {
  const [width, setWidth] = useState(initial);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    setWidth(el.clientWidth || initial);
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [initial]);
  return [ref, width];
}

/** Floating tooltip inside a relative parent. Text uses ink tokens, never series colour. */
export function ChartTooltip({
  x,
  y,
  title,
  rows,
}: {
  x: number;
  y: number;
  title: ReactNode;
  rows: { label: ReactNode; value: ReactNode; color?: string }[];
}) {
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute z-20 min-w-36 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-box border border-rule bg-paper px-3 py-2 text-label text-ink"
      style={{ left: x, top: y }}
    >
      <p className="mb-1 font-mono text-micro tracking-wide text-ink-3 uppercase">{title}</p>
      {rows.map((r, i) => (
        <p key={i} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-ink-2">
            {r.color && <span aria-hidden className="size-2 rounded-[2px]" style={{ background: r.color }} />}
            {r.label}
          </span>
          <span className="num font-mono font-semibold">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

/** The table view of a chart, for screen readers. */
export function ChartTable({ title, rows }: { title: string; rows: { label: string; value: string }[] }) {
  return (
    <table className="sr-only">
      <caption>{copy.charts.tableCaption(title)}</caption>
      <thead>
        <tr>
          <th scope="col">{copy.charts.labelColumn}</th>
          <th scope="col">{copy.charts.valueColumn}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <th scope="row">{r.label}</th>
            <td>{r.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Hairline panel with a mono uppercase title, an optional aside and a hint line. */
export function ChartPanel({
  title,
  hint,
  aside,
  children,
  className,
}: {
  title: string;
  hint?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={title} className={cn("flex min-w-0 flex-col gap-3 rounded-card border border-rule-soft bg-paper p-4", className)}>
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-mono text-micro font-medium tracking-wide text-ink-2 uppercase">{title}</h2>
          {hint && <p className="text-label text-ink-3">{hint}</p>}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** Legend row: swatch, label, value. Always present for two or more series. */
export function Legend({ items, format = (n) => nf.format(n) }: { items: Datum[]; format?: (n: number) => string }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((d, i) => (
        <li key={d.key} className="flex items-center gap-2 text-small">
          <span aria-hidden className="size-2.5 shrink-0 rounded-[2px]" style={{ background: d.color ?? seriesColor(i) }} />
          <span className="min-w-0 flex-1 truncate text-ink-2">{d.label}</span>
          <span className="num font-mono font-semibold text-ink">{format(d.value)}</span>
        </li>
      ))}
    </ul>
  );
}
