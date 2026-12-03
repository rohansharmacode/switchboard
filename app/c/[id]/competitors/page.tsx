"use client";

import { Suspense, use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { copy } from "@/lib/copy";
import { useCampaign, useCompetitors } from "@/lib/api/queries";
import { SchemaMismatchError } from "@/lib/api/errors";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { CompetitorCard } from "@/components/competitors/CompetitorCard";
import { TriggerDetail } from "@/components/competitors/BeforeAfter";
import { TriggerTimeline, type TimelineItem } from "@/components/competitors/TriggerTimeline";
import { triggerDate } from "@/components/competitors/format";
import { TRIGGER_ORDER, TriggerPill } from "@/components/competitors/meta";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { SkeletonTimeline } from "@/components/states/Skeletons";
import { ReplayBadge } from "@/components/shell/ReplayBadge";

const text = copy.competitors.page;

export default function CompetitorsPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<SkeletonTimeline />}>
      <Competitors params={params} />
    </Suspense>
  );
}

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

function Competitors({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const campaign = useCampaign(id);
  const competitors = useCompetitors(id);
  const [picked, setPicked] = useState<string | undefined>();

  const list = useMemo(() => competitors.data ?? [], [competitors.data]);
  const items = useMemo<TimelineItem[]>(
    () =>
      list
        .flatMap((competitor) =>
          competitor.history_available ? competitor.triggers.map((trigger) => ({ trigger, competitor, date: triggerDate(trigger) })) : [],
        )
        .sort((a, b) => a.date.getTime() - b.date.getTime()),
    [list],
  );
  // Default: the most recent price increase, else the newest trigger.
  const fallback = useMemo(() => {
    const newestFirst = [...items].reverse();
    return (newestFirst.find((i) => i.trigger.type === "price_increase") ?? newestFirst[0])?.trigger.id;
  }, [items]);
  const selectedId = items.some((i) => i.trigger.id === picked) ? picked : fallback;
  const index = items.findIndex((i) => i.trigger.id === selectedId);
  const selected = index >= 0 ? items[index] : undefined;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const next = items[index + (e.key === "ArrowRight" ? 1 : -1)];
      if (next) {
        e.preventDefault();
        setPicked(next.trigger.id);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, index]);

  const error = competitors.error;
  const mismatch = error instanceof SchemaMismatchError;
  const typeCounts = TRIGGER_ORDER.map((type) => [type, items.filter((i) => i.trigger.type === type).length] as const).filter(
    ([, n]) => n > 0,
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <h1 className="text-title font-semibold tracking-tight">{text.title}</h1>
            {campaign.data?.replay && <ReplayBadge />}
          </div>
          <p className="max-w-[64ch] text-body text-ink-2">{text.subtitle}</p>
        </div>
        {typeCounts.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {typeCounts.map(([type, n]) => (
              <TriggerPill key={type} type={type} count={n} />
            ))}
          </div>
        )}
      </header>

      {competitors.isPending ? (
        <div className="flex flex-col gap-6" aria-busy="true">
          <SkeletonTimeline />
          <SkeletonTimeline />
        </div>
      ) : error ? (
        <ErrorState
          title={mismatch ? copy.states.schemaMismatch.title : copy.states.error.title}
          message={mismatch ? copy.states.schemaMismatch.body : copy.states.error.body}
          onRetry={() => void competitors.refetch()}
          retrying={competitors.isFetching}
        />
      ) : list.length === 0 ? (
        <EmptyState
          title={text.emptyTitle}
          body={text.emptyBody}
          action={
            <Link href="/" className={cn(buttonVariants({ variant: "secondary", size: "lg" }))}>
              {text.emptyAction}
            </Link>
          }
        />
      ) : (
        <>
          {items.length > 0 && (
            <section className="overflow-hidden rounded-card border border-rule-soft bg-paper" aria-label={copy.competitors.timeline.title}>
              <TriggerTimeline competitors={list} items={items} selectedId={selectedId} onSelect={setPicked} />
              {selected && (
                <div className="border-t border-rule">
                  <TriggerDetail
                    item={selected}
                    index={index}
                    total={items.length}
                    onStep={(d) => {
                      const next = items[index + d];
                      if (next) setPicked(next.trigger.id);
                    }}
                  />
                </div>
              )}
            </section>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {list.map((c) => (
              <CompetitorCard key={c.domain} competitor={c} selectedId={selectedId} onSelect={setPicked} />
            ))}
          </div>

          <div className="flex items-center justify-between gap-4 rounded-card border border-rule-soft bg-paper px-5 py-4">
            <p className="text-body text-ink-2">{text.ctaNote}</p>
            <Link href={`/c/${id}/prospects`} className={cn(buttonVariants({ variant: "primary", size: "lg" }))}>
              {text.cta}
              <ArrowRight />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
