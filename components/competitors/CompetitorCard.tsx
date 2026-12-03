"use client";

import { ChevronRight } from "lucide-react";
import type { Competitor } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";
import { formatDate, triggerDate } from "./format";
import { Initials, TRIGGER_META, TRIGGER_ORDER, TriggerPill } from "./meta";

type Props = {
  competitor: Competitor;
  selectedId?: string;
  onSelect?: (id: string) => void;
};

/** Summary card: favicon placeholder, pricing now, trigger counts by type and a dated trigger list. */
export function CompetitorCard({ competitor, selectedId, onSelect }: Props) {
  const { name, domain, pricing_summary, triggers, history_available } = competitor;
  const sorted = [...triggers].sort((a, b) => triggerDate(b).getTime() - triggerDate(a).getTime());
  const types = TRIGGER_ORDER.filter((type) => triggers.some((tr) => tr.type === type));
  const active = triggers.some((tr) => tr.id === selectedId);

  return (
    <article
      className={cn(
        "flex flex-col overflow-hidden rounded-card border bg-paper transition-colors",
        active ? "border-accent/50" : "border-rule-soft",
      )}
    >
      <header className="flex items-center gap-3 border-b border-rule-soft px-5 py-4">
        <Initials name={name} size="lg" />
        <div className="min-w-0">
          <h3 className="truncate text-lead leading-tight font-semibold">{name}</h3>
          <p className="truncate font-mono text-label text-ink-3">{domain}</p>
        </div>
        <span
          className={cn(
            "num ml-auto rounded-full border px-2.5 py-1 font-mono text-label",
            history_available ? "border-rule-soft text-ink-2" : "border-dashed border-rule text-ink-3",
          )}
        >
          {history_available
            ? `${triggers.length} ${triggers.length === 1 ? copy.competitors.trigger : copy.competitors.triggers}`
            : copy.competitors.noHistoryLabel}
        </span>
      </header>

      <div className="flex flex-col gap-1 border-b border-rule-soft bg-paper-3 px-5 py-3">
        <span className="label">{copy.competitors.card.pricing}</span>
        <p className="font-mono text-small text-ink">{pricing_summary}</p>
      </div>

      {!history_available ? (
        <div className="flex flex-1 flex-col gap-1 px-5 py-5">
          <p className="text-body font-semibold">{copy.competitors.noHistory}</p>
          <p className="text-small text-ink-2">{copy.competitors.noTriggersBody}</p>
        </div>
      ) : triggers.length === 0 ? (
        <div className="flex flex-1 flex-col gap-1 px-5 py-5">
          <p className="text-body font-semibold">{copy.competitors.noTriggersTitle}</p>
          <p className="text-small text-ink-2">{copy.competitors.noTriggersBody}</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 px-5 pt-4 pb-3">
            {types.map((type) => (
              <TriggerPill key={type} type={type} count={triggers.filter((tr) => tr.type === type).length} />
            ))}
          </div>
          <ul className="flex flex-col pb-2">
            {sorted.map((tr) => {
              const on = tr.id === selectedId;
              const Icon = TRIGGER_META[tr.type].icon;
              const date = triggerDate(tr);
              return (
                <li key={tr.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={copy.competitors.card.select(formatDate(date))}
                    onClick={() => onSelect?.(tr.id)}
                    className={cn(
                      "group flex w-full items-center gap-3 border-l-2 px-5 py-2.5 text-left transition-colors",
                      on ? "border-accent bg-accent-soft" : "border-transparent hover:bg-paper-3",
                    )}
                  >
                    <Icon aria-hidden className={cn("size-4 shrink-0", TRIGGER_META[tr.type].text)} />
                    <time dateTime={date.toISOString()} className="num w-24 shrink-0 font-mono text-label text-ink-2">
                      {formatDate(date)}
                    </time>
                    <span className="min-w-0 flex-1 truncate text-small">{tr.magnitude_text}</span>
                    <ChevronRight
                      aria-hidden
                      className={cn("size-4 shrink-0 transition-transform", on ? "text-accent" : "text-ink-3 group-hover:translate-x-0.5")}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </article>
  );
}
