"use client";

import { Suspense, use } from "react";
import Link from "next/link";
import { copy } from "@/lib/copy";
import { useCampaign, useCompetitors, useProspects } from "@/lib/api/queries";
import { SchemaMismatchError } from "@/lib/api/errors";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { CompetitorTabs } from "@/components/competitors/CompetitorTabs";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { SkeletonTimeline } from "@/components/states/Skeletons";
import { ReplayBadge } from "@/components/shell/ReplayBadge";

const text = copy.competitorTabs;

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
  const prospects = useProspects(id);

  const error = competitors.error;
  const mismatch = error instanceof SchemaMismatchError;
  const list = competitors.data ?? [];

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <div className="flex items-center gap-3">
          <h1 className="text-title font-semibold tracking-tight text-ink">{text.title}</h1>
          {campaign.data?.replay && <ReplayBadge />}
        </div>
        {list.length > 0 && (
          <Link href={`/c/${id}/prospects`} className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}>
            {text.allProspects}
          </Link>
        )}
      </header>

      {competitors.isPending ? (
        <div className="flex flex-col gap-6" aria-busy="true">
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
          title={copy.competitors.page.emptyTitle}
          body={copy.competitors.page.emptyBody}
          action={
            <Link href="/" className={cn(buttonVariants({ variant: "secondary", size: "lg" }))}>
              {copy.competitors.page.emptyAction}
            </Link>
          }
        />
      ) : (
        <CompetitorTabs campaignId={id} competitors={list} prospects={prospects.data ?? []} />
      )}
    </div>
  );
}
