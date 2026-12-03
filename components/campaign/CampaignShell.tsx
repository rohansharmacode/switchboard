"use client";

import { use, type ReactNode } from "react";
import { ErrorState } from "@/components/states/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonTiles } from "@/components/states/Skeletons";
import { RoiPanel } from "@/components/roi/RoiPanel";
import { SchemaMismatchError } from "@/lib/api/errors";
import { useCampaign, useRunStream } from "@/lib/api/queries";
import { copy } from "@/lib/copy";
import { CampaignHeader } from "./CampaignHeader";
import { CampaignTabs } from "./CampaignTabs";
import { RunStreamProvider } from "./RunStreamContext";

export function CampaignShellSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-11 w-full" />
      <SkeletonTiles count={3} />
    </div>
  );
}

export function CampaignShell({ params, children }: { params: Promise<{ id: string }>; children: ReactNode }) {
  const { id } = use(params);
  const campaign = useCampaign(id);
  const stream = useRunStream(id);

  if (campaign.isPending) return <CampaignShellSkeleton />;

  if (campaign.isError) {
    const mismatch = campaign.error instanceof SchemaMismatchError;
    return (
      <ErrorState
        title={mismatch ? copy.states.schemaMismatch.title : copy.states.error.title}
        message={mismatch ? copy.states.schemaMismatch.body : copy.states.error.body}
        onRetry={() => void campaign.refetch()}
        retrying={campaign.isFetching}
      />
    );
  }

  return (
    <div className="flex flex-col gap-10">
      <CampaignHeader campaign={campaign.data} />
      <CampaignTabs id={id} />
      <RoiPanel roi={campaign.data.roi} counters={stream.counters} />
      <RunStreamProvider value={stream}>{children}</RunStreamProvider>
    </div>
  );
}
