"use client";

import { motion } from "motion/react";
import { ArrowDown, ExternalLink } from "lucide-react";
import type { Competitor, Trigger } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { cn } from "@/components/ui/cn";
import { diffWords } from "@/components/competitors/diff";
import { formatDate, triggerDate } from "@/components/competitors/format";
import { newestFirst } from "@/components/competitors/window";

const text = copy.competitorTabs.differences;
const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export const panelClass = "rounded-[var(--radius)] border border-line bg-panel transition-colors duration-200 hover:border-line-strong";
export const labelClass = "text-label font-medium text-ink-3";

/** Before line keeps removed words, struck through. After line marks added words on the accent tint. */
function QuoteDiff({ trigger }: { trigger: Trigger }) {
  const parts = diffWords(trigger.before_quote ?? "", trigger.after_quote ?? "");
  return (
    <div className="grid grid-cols-[4.5rem_1fr] items-baseline gap-x-4 gap-y-2">
      <span className={labelClass}>{text.before}</span>
      <p className="text-body leading-relaxed text-ink-3">
        {trigger.before_quote === null && "No quote available"}
        {parts
          .filter((p) => p.kind !== "add")
          .map((p, i) =>
            p.kind === "del" ? (
              <del key={i} className="text-ink-2 decoration-danger decoration-2">
                {p.text}
              </del>
            ) : (
              <span key={i}>{p.text}</span>
            ),
          )}
      </p>
      <span aria-hidden className="col-start-2 text-ink-3">
        <ArrowDown className="size-4" />
      </span>
      <span className={labelClass}>{text.after}</span>
      <p className="text-body leading-relaxed text-ink">
        {trigger.after_quote === null && "No quote available"}
        {parts
          .filter((p) => p.kind !== "del")
          .map((p, i) =>
            p.kind === "add" ? (
              <ins key={i} className="rounded-[var(--radius)] bg-accent-soft px-1 font-semibold text-ink no-underline">
                {p.text}
              </ins>
            ) : (
              <span key={i}>{p.text}</span>
            ),
          )}
      </p>
    </div>
  );
}

function ChangeRow({ trigger, index }: { trigger: Trigger; index: number }) {
  return (
    <motion.li
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: EASE_OUT, delay: Math.min(index, 10) * 0.03 }}
      className="flex flex-col gap-4 border-t border-line px-5 py-5 first:border-t-0"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="rounded-[var(--radius)] border border-line px-2 py-1 text-label font-medium text-ink-2">
          {copy.competitors.triggerTypes[trigger.type]}
        </span>
        <span className="text-lead font-semibold tracking-tight text-ink">{trigger.magnitude_text}</span>
        <span className="ml-auto font-serif text-small text-ink-2">{formatDate(triggerDate(trigger))}</span>
      </div>
      <QuoteDiff trigger={trigger} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-micro text-ink-3">
        <span>
          {text.before} {trigger.before_acquired_at ? formatDate(trigger.before_acquired_at) : "Unknown date"}
        </span>
        <span>
          {text.after} {trigger.after_acquired_at ? formatDate(trigger.after_acquired_at) : "Unknown date"}
        </span>
        <span className="ml-auto flex gap-4">
          {trigger.before_snapshot_url && (
            <a href={trigger.before_snapshot_url} target="_blank" rel="noreferrer" className="hover:text-accent">
              {text.snapshotBefore}
            </a>
          )}
          {trigger.after_snapshot_url && (
            <a href={trigger.after_snapshot_url} target="_blank" rel="noreferrer" className="hover:text-accent">
              {text.snapshotAfter}
            </a>
          )}
          <a href={trigger.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-accent">
            {text.source}
            <ExternalLink aria-hidden className="size-3" />
          </a>
        </span>
      </div>
    </motion.li>
  );
}

export function DifferencesCard({ competitor, className }: { competitor: Competitor; className?: string }) {
  const triggers = competitor.history_available ? newestFirst(competitor.triggers) : [];
  return (
    <section aria-label={text.title} className={cn(panelClass, "flex flex-col", className)}>
      <header className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-4">
        <h2 className="text-lead font-semibold tracking-tight text-ink">{text.title}</h2>
        {triggers.length > 0 && <span className="num font-mono text-small text-ink-2">{triggers.length}</span>}
      </header>
      <div className="flex flex-col gap-1 border-b border-line bg-panel-2 px-5 py-3">
        <span className={labelClass}>{text.pricingNow}</span>
        <p className="text-body text-ink">{competitor.pricing_summary}</p>
      </div>
      {triggers.length > 0 ? (
        <ol className="flex flex-col">
          {triggers.map((t, i) => (
            <ChangeRow key={t.id} trigger={t} index={i} />
          ))}
        </ol>
      ) : (
        <p className="px-5 py-6 text-body text-ink-2">{competitor.history_available ? text.none : text.noHistory}</p>
      )}
    </section>
  );
}
