"use client";

import Link from "next/link";
import { use } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { SkeletonRows } from "@/components/states/Skeletons";
import { ReplayBadge } from "@/components/shell/ReplayBadge";
import { ProspectsTable } from "@/components/prospects/ProspectsTable";
import { ProspectsOverview } from "@/components/prospects/ProspectsOverview";
import { SchemaMismatchError } from "@/lib/api/errors";
import { useCampaign, useCompetitors, useProspects } from "@/lib/api/queries";
import { copy } from "@/lib/copy";

export function ProspectsScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const campaign = useCampaign(id);
  const prospects = useProspects(id);
  const competitors = useCompetitors(id);
  const schema = prospects.error instanceof SchemaMismatchError;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <h1 className="text-title font-semibold tracking-tight">{copy.prospects.title}</h1>
        {prospects.data && prospects.data.length > 0 && (
          <span className="num rounded-full border border-rule-soft bg-paper px-2.5 py-0.5 font-mono text-label text-ink-2">
            {prospects.data.length}
          </span>
        )}
        {campaign.data?.replay && <ReplayBadge />}
      </div>

      {prospects.isPending ? (
        <SkeletonRows rows={6} />
      ) : prospects.isError ? (
        <ErrorState
          title={schema ? copy.states.schemaMismatch.title : copy.states.error.title}
          message={schema ? copy.states.schemaMismatch.body : copy.states.error.body}
          onRetry={() => prospects.refetch()}
          retrying={prospects.isFetching}
        />
      ) : prospects.data.length === 0 ? (
        <EmptyState
          title={copy.prospects.empty.title}
          body={copy.prospects.empty.body}
          action={
            <Button asChild variant="primary">
              <Link href={`/c/${id}`}>{copy.prospects.empty.action}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <ProspectsOverview prospects={prospects.data} />
          <ProspectsTable prospects={prospects.data} competitors={competitors.data} campaignId={id} />
        </>
      )}
    </div>
  );
}
