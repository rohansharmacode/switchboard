"use client";

import { motion } from "motion/react";
import type { RunEvent } from "@/lib/api/types";
import { copy } from "@/lib/copy";

const W = 320;
const H = 88;
const BASE = 30; // baseline: refunds rise above it, spends fall below it
const GAP = 2;

const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });

/**
 * Credit burn sparkline built from the stream. One bar per step that moved
 * credits, in arrival order. Spends hang below the baseline in ink, the
 * latest in accent; refunds rise above it in green.
 */
export function CreditBurn({ events }: { events: RunEvent[] }) {
  const moves = events.filter((e) => e.credits_delta !== 0);
  if (moves.length === 0) {
    return <p className="flex h-[88px] items-center text-small text-ink-3">{copy.run.burnEmpty}</p>;
  }
  const max = Math.max(...moves.map((e) => Math.abs(e.credits_delta)));
  const slots = Math.max(moves.length, 24);
  const bw = (W - GAP * (slots - 1)) / slots;
  const down = H - BASE - 4;
  const up = BASE - 4;

  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[88px] w-full" role="img" aria-label={copy.run.burnAria} preserveAspectRatio="none">
        <line x1="0" x2={W} y1={BASE} y2={BASE} stroke="var(--rule)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {moves.map((e, i) => {
          const refund = e.credits_delta > 0;
          const h = Math.max(2, (Math.abs(e.credits_delta) / max) * (refund ? up : down));
          const x = i * (bw + GAP);
          const last = i === moves.length - 1;
          return (
            <motion.rect
              key={e.id}
              x={x}
              width={bw}
              y={refund ? BASE - h : BASE}
              height={h}
              rx={Math.min(1.5, bw / 2)}
              fill={refund ? "var(--good)" : last ? "var(--accent)" : "var(--ink-3)"}
              style={{ transformOrigin: `${x + bw / 2}px ${BASE}px` }}
              initial={{ scaleY: 0, opacity: 0 }}
              animate={{ scaleY: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 22 }}
            />
          );
        })}
      </svg>
      <figcaption className="flex justify-between font-mono text-micro text-ink-3">
        <time dateTime={moves[0].ts}>{timeFmt.format(new Date(moves[0].ts))}</time>
        <time dateTime={moves[moves.length - 1].ts}>{timeFmt.format(new Date(moves[moves.length - 1].ts))}</time>
      </figcaption>
    </figure>
  );
}
