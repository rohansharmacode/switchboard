"use client";

import { Suspense, use, useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { copy } from "@/lib/copy";
import { useCampaign, useCompetitors } from "@/lib/api/queries";
import { SchemaMismatchError } from "@/lib/api/errors";
import type { Competitor } from "@/lib/api/types";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { CompetitorCard } from "@/components/competitors/CompetitorCard";
import { triggerDate } from "@/components/competitors/format";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { SkeletonTimeline } from "@/components/states/Skeletons";
import { ReplayBadge } from "@/components/shell/ReplayBadge";

// TODO(lead): move into lib/copy.ts under competitors at merge.
const text = {
  title: "What your competitors changed",
  subtitle: "Each trigger shows the saved page before and after the change, with the dates we captured them.",
  cta: "Find their unhappy customers",
  emptyTitle: "No competitors found yet",
  emptyBody: "Start a run and Switchboard will look for competitors and their recent changes.",
  emptyAction: "Start a run",
} as const;

/** Put the most recent price increase first so CompetitorCard pre-selects it. Falls back to the newest trigger. */
function preselect(c: Competitor): Competitor {
  const sorted = [...c.triggers].sort((a, b) => triggerDate(b).getTime() - triggerDate(a).getTime());
  const first = sorted.find((t) => t.type === "price_increase") ?? sorted[0];
  if (!first) return c;
  return { ...c, triggers: [first, ...c.triggers.filter((t) => t.id !== first.id)] };
}

export default function CompetitorsPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<SkeletonTimeline />}>
      <Competitors params={params} />
    </Suspense>
  );
}

function Competitors({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const campaign = useCampaign(id);
  const competitors = useCompetitors(id);

  const list = useMemo(() => (competitors.data ?? []).map(preselect), [competitors.data]);
  const error = competitors.error;
  const mismatch = error instanceof SchemaMismatchError;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-4">
          <h1 className="font-serif text-hero leading-none">{text.title}</h1>
          {campaign.data?.replay && <ReplayBadge />}
        </div>
        <p className="max-w-[64ch] text-lead text-ink-2">{text.subtitle}</p>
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
          <div className="flex flex-col gap-8">
            {list.map((c) => (
              <CompetitorCard key={c.domain} competitor={c} />
            ))}
          </div>
          <div>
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
