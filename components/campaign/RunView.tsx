"use client";

import Link from "next/link";
import { use } from "react";
import { PauseCircle } from "lucide-react";
import { RoiPanel } from "@/components/roi/RoiPanel";
import { ActivityFeed } from "@/components/run/ActivityFeed";
import { RunProgress } from "@/components/run/RunProgress";
import { useSharedRunStream } from "./RunStreamContext";
import { SkeletonRows } from "@/components/states/Skeletons";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { buttonVariants } from "@/components/ui/button";
import { isPaymentEvent, useCampaign } from "@/lib/api/queries";
import { copy } from "@/lib/copy";

/** Run tab: return on credits, one compact progress card, then the live activity feed. */
export function RunView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { events, counters, status: streamStatus, payment } = useSharedRunStream();
  const campaign = useCampaign(id).data;
  const campaignDone = campaign?.status === "done";
  // A saved run has no step log. Treat it as finished instead of waiting for events.
  const savedRun = campaignDone && events.length === 0;
  const status = savedRun ? "done" : streamStatus;
  const lastEvent = events[events.length - 1];
  const paused = payment !== null || (lastEvent ? isPaymentEvent(lastEvent) : false);

  if (status === "error") {
    return <ErrorState message={copy.campaign.stream.error} onRetry={() => window.location.reload()} />;
  }

  const statusText =
    status === "reconnecting"
      ? copy.run.reconnecting
      : status === "done"
        ? copy.campaign.stream.done
        : status === "connecting"
          ? copy.campaign.stream.connecting
          : copy.campaign.stream.open;

  const tone = status === "done" ? "good" : status === "reconnecting" || paused ? "warn" : "live";

  return (
    <div className="flex flex-col gap-4">
      <RoiPanel roi={campaign?.roi} counters={counters} />

      {paused && (
        <p className="flex items-center gap-3 rounded-box border border-warn/30 bg-warn-bg px-5 py-3 text-body text-warn">
          <PauseCircle aria-hidden className="size-5 shrink-0" />
          {copy.campaign.paused}
        </p>
      )}

      <RunProgress
        campaignId={id}
        events={events}
        counters={counters}
        done={status === "done"}
        running={(status === "open" || status === "connecting") && !paused}
        statusText={statusText}
        tone={tone}
      />

      {savedRun ? (
        <EmptyState title={copy.campaign.savedRunTitle} body={copy.campaign.savedRunBody} />
      ) : status === "connecting" && events.length === 0 ? (
        <SkeletonRows rows={6} />
      ) : events.length === 0 ? (
        <EmptyState
          title={copy.states.empty.title}
          body={copy.states.empty.body}
          action={
            <Link href="/" className={buttonVariants({ variant: "secondary" })}>
              {copy.states.empty.action}
            </Link>
          }
        />
      ) : (
        <ActivityFeed events={events} running={status === "open"} />
      )}
    </div>
  );
}
