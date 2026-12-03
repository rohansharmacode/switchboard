"use client";

import { useEffect, useRef, useState } from "react";
import { Activity, Bot, CreditCard, Layers, Search, type LucideIcon } from "lucide-react";
import type { Counters, Source } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";
import { SOURCE_BG, SOURCE_LABEL, SOURCE_TEXT } from "./source";

const nf = new Intl.NumberFormat("en-US");

const SOURCE_ICON: Record<Source, LucideIcon> = {
  keenable: Search,
  builtwith: Layers,
  creem: CreditCard,
  llm: Bot,
  system: Activity,
};

/** Tweens the shown number up to the target. Respects reduced motion. */
function useTickUp(target: number, initial = target, duration = 700) {
  const [shown, setShown] = useState(initial);
  // Always holds the number on screen, so a restarted effect tweens from there.
  const shownRef = useRef(initial);

  useEffect(() => {
    const from = shownRef.current;
    if (from === target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = reduce ? 1 : Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (target - from) * eased);
      shownRef.current = next;
      setShown(next);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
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
  const Icon = SOURCE_ICON[source];

  return (
    <div className={cn("glass flex items-center justify-between gap-4 p-6", className)}>
      <div className="flex min-w-0 flex-col gap-2">
        <span className="text-small font-bold text-ink-2">{label}</span>
        <span className="flex items-baseline gap-3">
          <span className="num text-hero font-bold tracking-tight" aria-hidden>
            {nf.format(shown)}
          </span>
          <span className={cn("text-small font-bold", SOURCE_TEXT[source])}>{SOURCE_LABEL[source]}</span>
        </span>
      </div>
      <span aria-hidden className={cn("icon-box size-14 text-paper", SOURCE_BG[source])}>
        <Icon className="size-7" />
      </span>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {label}: {nf.format(value)}
      </span>
    </div>
  );
}

export function RunCounters({ counters, from }: { counters: Counters; from?: Counters }) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
      <CounterTile label={copy.run.tiles.searches} source="keenable" value={counters.keenable_calls} from={from?.keenable_calls} />
      <CounterTile
        label={copy.run.tiles.techLookups}
        source="builtwith"
        value={counters.builtwith_lookups}
        from={from?.builtwith_lookups}
      />
      <CounterTile label={copy.run.tiles.creditsSpent} source="creem" value={counters.credits_spent} from={from?.credits_spent} />
    </div>
  );
}
