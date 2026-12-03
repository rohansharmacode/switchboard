"use client";

import { useEffect, useRef, useState } from "react";
import type { Counters, Source } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { SOURCE_BG, SOURCE_LABEL, SOURCE_TEXT } from "./source";

const nf = new Intl.NumberFormat("en-US");

/** Tweens the shown number up to the target. Respects reduced motion. */
function useTickUp(target: number, initial = target, duration = 700) {
  const [shown, setShown] = useState(initial);
  const fromRef = useRef(initial);

  useEffect(() => {
    const from = fromRef.current;
    if (from === target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = reduce ? 1 : Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(from + (target - from) * eased));
      if (t < 1) raf = requestAnimationFrame(step);
      else fromRef.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      fromRef.current = target;
    };
  }, [target, duration]);

  return shown;
}

type CounterTileProps = {
  label: string;
  value: number;
  source: Source;
  /** Start value for the first tick-up, for example 0 on a fresh run. */
  from?: number;
  className?: string;
};

export function CounterTile({ label, value, source, from, className }: CounterTileProps) {
  const shown = useTickUp(value, from ?? value);

  return (
    <div className={cn("relative flex flex-col gap-3 p-5 pt-6", className)}>
      <span aria-hidden className={cn("absolute inset-x-0 top-0 h-1", SOURCE_BG[source])} />
      <div className="flex items-baseline justify-between gap-3">
        <span className="label">{label}</span>
        <span className={cn("label", SOURCE_TEXT[source])}>{SOURCE_LABEL[source]}</span>
      </div>
      <span className="num text-hero font-semibold tracking-tight" aria-hidden>
        {nf.format(shown)}
      </span>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {label}: {nf.format(value)}
      </span>
    </div>
  );
}

export function RunCounters({ counters, from }: { counters: Counters; from?: Counters }) {
  return (
    <div className="grid grid-cols-1 border border-rule sm:grid-cols-4 sm:divide-x sm:divide-rule-soft">
      <CounterTile label="Searches" source="keenable" value={counters.keenable_calls} from={from?.keenable_calls} />
      <CounterTile
        label="Tech lookups"
        source="builtwith"
        value={counters.builtwith_lookups}
        from={from?.builtwith_lookups}
      />
      <CounterTile label="Credits spent" source="creem" value={counters.credits_spent} from={from?.credits_spent} />
      <CounterTile label="Credits refunded" source="creem" value={counters.credits_refunded} from={from?.credits_refunded} />
    </div>
  );
}
