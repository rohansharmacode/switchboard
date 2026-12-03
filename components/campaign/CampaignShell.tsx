"use client";

import { Suspense, use, useEffect, useRef, type ReactNode } from "react";
import { ErrorState } from "@/components/states/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonTiles } from "@/components/states/Skeletons";
import { toast } from "@/components/ui/toast";
import { RoiPanel } from "@/components/roi/RoiPanel";
import { SchemaMismatchError } from "@/lib/api/errors";
import { useCampaign, useRunStream, type RunStreamState } from "@/lib/api/queries";
import { copy } from "@/lib/copy";
import { CampaignHeader } from "./CampaignHeader";
import { CampaignTabs } from "./CampaignTabs";
import { RunStreamProvider } from "./RunStreamContext";

export function CampaignShellSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Loading">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-5 w-96" />
      </div>
      <Skeleton className="h-11 w-full" />
      <SkeletonTiles count={4} />
    </div>
  );
}

/** One toast per refund the stream reports. Each event id toasts once. */
function useRefundToasts(events: RunStreamState["events"]) {
  const seen = useRef(new Set<string>());
  useEffect(() => {
    for (const e of events) {
      if (seen.current.has(e.id)) continue;
      seen.current.add(e.id);
      if (e.credits_delta > 0) {
        toast({ tone: "refund", title: copy.toast.refund(e.credits_delta), body: e.message || copy.toast.refundBody });
      }
    }
  }, [events]);
}

export function CampaignShell({ params, children }: { params: Promise<{ id: string }>; children: ReactNode }) {
  const { id } = use(params);
  const campaign = useCampaign(id);
  const stream = useRunStream(id);
  useRefundToasts(stream.events);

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
    <div className="flex flex-col gap-8">
      <CampaignHeader campaign={campaign.data} />
      <div className="flex flex-col gap-6">
        <Suspense fallback={<Skeleton className="h-11 w-full" />}>
          <CampaignTabs id={id} />
        </Suspense>
        <RoiPanel roi={campaign.data.roi} counters={stream.counters} />
      </div>
      <RunStreamProvider value={stream}>{children}</RunStreamProvider>
    </div>
  );
}
