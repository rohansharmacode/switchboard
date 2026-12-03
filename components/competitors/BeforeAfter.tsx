"use client";

import { useMemo } from "react";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import type { Competitor, Trigger } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";
import { diffWords, type DiffPart } from "./diff";
import { formatDate, hostOf } from "./format";
import { Initials, Kbd, TriggerPill } from "./meta";
import { useEnter } from "./motion";

export type TimelineItem = { trigger: Trigger; competitor: Competitor; date: Date };

const c = copy.competitors;

function DiffSide({
  side,
  parts,
  acquiredAt,
  href,
  available,
  snapshotAvailable,
}: {
  side: "before" | "after";
  parts: DiffPart[];
  acquiredAt: string | null;
  href: string;
  available: boolean;
  snapshotAvailable: boolean;
}) {
  const before = side === "before";
  return (
    <figure className="flex min-w-0 flex-col">
      <figcaption
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-rule-soft px-5 py-2.5",
          before ? "bg-bad-bg/70" : "bg-good-bg/80",
        )}
      >
        <span className="flex items-baseline gap-3">
          <span className={cn("text-small font-semibold", before ? "text-[#b91c1c]" : "text-good")}>
            {before ? c.before : c.after}
          </span>
          <time dateTime={acquiredAt ?? undefined} className="num font-mono text-label text-ink-2">
            {acquiredAt ? formatDate(acquiredAt) : "Unknown date"}
          </time>
        </span>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-mono text-label text-accent underline-offset-4 hover:underline"
        >
          {hostOf(href)}
          <ExternalLink aria-hidden className="size-3.5" />
          <span className="sr-only">{snapshotAvailable ? c.viewSnapshot : c.sourcePage}</span>
        </a>
      </figcaption>
      <div className="flex flex-1 font-mono text-body leading-relaxed">
        <span
          aria-hidden
          className={cn(
            "w-10 shrink-0 border-r border-rule-soft py-3 text-center select-none",
            before ? "bg-bad-bg/50 text-[#b91c1c]" : "bg-good-bg/60 text-good",
          )}
        >
          {before ? "-" : "+"}
        </span>
        <p className="min-w-0 flex-1 px-4 py-3 break-words whitespace-pre-wrap">
          {!available && <span className="text-ink-3">No historical quote available</span>}
          {available && parts.map((p, i) =>
            p.kind === "same" || !p.text.trim() ? (
              <span key={i}>{p.text}</span>
            ) : p.kind === "del" ? (
              <del key={i} className="rounded-[3px] bg-[#fee2e2] px-0.5 text-[#b91c1c] decoration-[#b91c1c]/70 decoration-2">
                {p.text}
              </del>
            ) : (
              <ins key={i} className="rounded-[3px] bg-[#dcfce7] px-0.5 text-good no-underline">
                {p.text}
              </ins>
            ),
          )}
        </p>
      </div>
    </figure>
  );
}

/** Split diff of the two saved quotes: removed words struck in red, added words in green. */
export function DiffView({ trigger }: { trigger: Trigger }) {
  const parts = useMemo(() => diffWords(trigger.before_quote ?? "", trigger.after_quote ?? ""), [trigger.before_quote, trigger.after_quote]);
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 md:divide-x md:divide-rule-soft">
      <DiffSide
        side="before"
        parts={parts.filter((p) => p.kind !== "add")}
        acquiredAt={trigger.before_acquired_at}
        href={trigger.before_snapshot_url ?? trigger.source_url}
        available={trigger.before_quote !== null}
        snapshotAvailable={Boolean(trigger.before_snapshot_url)}
      />
      <DiffSide
        side="after"
        parts={parts.filter((p) => p.kind !== "del")}
        acquiredAt={trigger.after_acquired_at}
        href={trigger.after_snapshot_url ?? trigger.source_url}
        available={trigger.after_quote !== null}
        snapshotAvailable={Boolean(trigger.after_snapshot_url)}
      />
    </div>
  );
}

type DetailProps = {
  item: TimelineItem;
  index: number;
  total: number;
  onStep: (delta: number) => void;
};

/** The selected trigger: header, step controls and the before and after diff. */
export function TriggerDetail({ item, index, total, onStep }: DetailProps) {
  const { trigger, competitor } = item;
  const ref = useEnter<HTMLDivElement>(trigger.id);
  return (
    <div ref={ref}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-rule-soft px-5 py-3">
        <Initials name={competitor.name} />
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <TriggerPill type={trigger.type} />
            <span className="font-mono text-label text-ink-3">{competitor.domain}</span>
          </div>
          <p className="text-lead leading-snug font-semibold">{trigger.magnitude_text}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-4">
          {trigger.effective_date && (
            <span className="flex flex-col items-end">
              <span className="label">{c.timeline.effective}</span>
              <time dateTime={trigger.effective_date} className="num font-mono text-small font-semibold">
                {formatDate(trigger.effective_date)}
              </time>
            </span>
          )}
          <div className="flex items-center rounded-box border border-rule-soft">
            <button
              type="button"
              aria-label={c.detail.prev}
              disabled={index <= 0}
              onClick={() => onStep(-1)}
              className="grid size-9 place-items-center text-ink-2 hover:bg-paper-2 hover:text-ink disabled:opacity-35"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="num border-x border-rule-soft px-3 font-mono text-label leading-9 text-ink-2">
              {c.detail.position(index + 1, total)}
            </span>
            <button
              type="button"
              aria-label={c.detail.next}
              disabled={index >= total - 1}
              onClick={() => onStep(1)}
              className="grid size-9 place-items-center text-ink-2 hover:bg-paper-2 hover:text-ink disabled:opacity-35"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
          <a
            href={trigger.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-box border border-rule-soft px-3 text-small font-medium text-ink hover:border-rule hover:bg-paper-2"
          >
            {c.sourcePage}
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
        </div>
      </div>
      <DiffView trigger={trigger} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule-soft bg-paper-3 px-5 py-2.5 text-label text-ink-3">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-[2px] bg-[#fee2e2] ring-1 ring-[#b91c1c]/40" />
          {c.detail.removed}
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-[2px] bg-[#dcfce7] ring-1 ring-good/40" />
          {c.detail.added}
        </span>
        <span className="ml-auto hidden items-center gap-1 md:flex">
          <Kbd>&larr;</Kbd>
          <Kbd>&rarr;</Kbd>
        </span>
      </div>
    </div>
  );
}
