"use client";

import type { Counters, Source } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { Tip } from "@/components/ui/tooltip";
import { useTickUp } from "@/components/ui/use-tick-up";
import { copy } from "@/lib/copy";
import { SOURCE_ICON, SOURCE_LABEL, SOURCE_TEXT, SOURCE_TINT } from "./source";

const nf = new Intl.NumberFormat("en-US");

type CounterTileProps = {
  label: string;
  value: number;
  source: Source;
  /** Where the number comes from, shown on hover and focus. */
  tooltip: string;
  /** Start value for the first tick-up, for example 0 on a fresh run. */
  from?: number;
  className?: string;
};

export function CounterTile({ label, value, source, tooltip, from, className }: CounterTileProps) {
  const shown = useTickUp(value, from ?? value);
  const Icon = SOURCE_ICON[source];

  return (
    <div className={cn("flex items-center gap-4 px-5 py-4", className)}>
      <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-box", SOURCE_TINT[source], SOURCE_TEXT[source])}>
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Tip content={tooltip} className="w-fit">
          <span className="text-small font-medium text-ink-2 underline decoration-rule decoration-dotted underline-offset-4">
            {label}
          </span>
        </Tip>
        <span className={cn("text-label", SOURCE_TEXT[source])}>
          {SOURCE_LABEL[source]}
        </span>
      </div>
      <span className="num font-mono text-stat font-medium" aria-hidden>
        {nf.format(shown)}
      </span>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {label}: {nf.format(value)}
      </span>
    </div>
  );
}

export function RunCounters({ counters, from, className }: { counters: Counters; from?: Counters; className?: string }) {
  const t = copy.run.tooltips;
  return (
    <div className={cn("glass divide-y divide-rule-faint", className)}>
      <CounterTile
        label={copy.run.tiles.searches}
        source="keenable"
        tooltip={t.searches}
        value={counters.keenable_calls}
        from={from?.keenable_calls}
      />
      <CounterTile
        label={copy.run.tiles.techLookups}
        source="builtwith"
        tooltip={t.techLookups}
        value={counters.builtwith_lookups}
        from={from?.builtwith_lookups}
      />
      <CounterTile
        label={copy.run.tiles.creditsSpent}
        source="creem"
        tooltip={t.creditsSpent}
        value={counters.credits_spent}
        from={from?.credits_spent}
      />
      <CounterTile
        label="Credits refunded"
        source="creem"
        tooltip="Credits returned for unqualified leads."
        value={counters.credits_refunded}
        from={from?.credits_refunded}
      />
    </div>
  );
}
