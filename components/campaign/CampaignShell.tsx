"use client";

import { Suspense, use, useEffect, useRef, type ReactNode } from "react";
import { ErrorState } from "@/components/states/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonTiles } from "@/components/states/Skeletons";
import { hasToast, toast } from "@/components/ui/toast";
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

/** Refund event ids already handled, per campaign. Module scope so a revisit does not toast again. */
const seenRefunds = new Map<string, Set<string>>();
/** Running refund tally for the grouped toast, per campaign. Resets once the toast is gone. */
const refundTally = new Map<string, { count: number; credits: number }>();

/**
 * One grouped toast for refunds that arrive live. History is never toasted: events
 * before the stream is open, the first 500 ms burst after the first event, and
 * events stamped before this screen mounted are only marked as seen.
 */
function useRefundToasts(campaignId: string, events: RunStreamState["events"], status: RunStreamState["status"]) {
  const mountedAt = useRef(0);
  const burstUntil = useRef(0);
  useEffect(() => {
    mountedAt.current = Date.now();
  }, []);
  useEffect(() => {
    let seen = seenRefunds.get(campaignId);
    if (!seen) {
      seen = new Set();
      seenRefunds.set(campaignId, seen);
    }
    const now = Date.now();
    if (events.length > 0 && burstUntil.current === 0) burstUntil.current = now + 500;
    for (const e of events) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      const history = status !== "open" || now < burstUntil.current || Date.parse(e.ts) < mountedAt.current - 1000;
      if (history) continue;
      if (e.credits_delta > 0) {
        const key = `refund:${campaignId}`;
        const prev = hasToast(key) ? refundTally.get(campaignId) : undefined;
        const tally = { count: (prev?.count ?? 0) + 1, credits: (prev?.credits ?? 0) + e.credits_delta };
        refundTally.set(campaignId, tally);
        toast({
          key,
          tone: "refund",
          title: copy.toast.refundGroup(tally.count, tally.credits),
          body: tally.count === 1 ? e.message || copy.toast.refundBody : copy.toast.refundBody,
        });
      }
    }
  }, [campaignId, events, status]);
}

export function CampaignShell({ params, children }: { params: Promise<{ id: string }>; children: ReactNode }) {
  const { id } = use(params);
  const campaign = useCampaign(id);
  const stream = useRunStream(id);
  useRefundToasts(id, stream.events, stream.status);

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
    <div className="flex flex-col gap-5">
      <CampaignHeader campaign={campaign.data} />
      <Suspense fallback={<Skeleton className="h-11 w-full" />}>
        <CampaignTabs id={id} />
      </Suspense>
      <RunStreamProvider value={stream}>{children}</RunStreamProvider>
    </div>
  );
}
