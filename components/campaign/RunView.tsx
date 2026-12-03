"use client";

import Link from "next/link";
import { use } from "react";
import { RunLog } from "@/components/run/RunLog";
import { RunCounters } from "@/components/run/CounterTile";
import { useSharedRunStream } from "./RunStreamContext";
import { SkeletonRows, SkeletonTiles } from "@/components/states/Skeletons";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { isPaymentEvent, useCampaign } from "@/lib/api/queries";
import { copy } from "@/lib/copy";

const ZERO = { keenable_calls: 0, builtwith_lookups: 0, credits_spent: 0 };

export function RunView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { events, counters, status: streamStatus, payment } = useSharedRunStream();
  const campaignDone = useCampaign(id).data?.status === "done";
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

  return (
    <div className="flex flex-col gap-6">
      <p role="status" className="label flex items-center gap-2">
        <span
          aria-hidden
          className={cn(
            "size-2",
            status === "done" ? "bg-good" : status === "reconnecting" ? "bg-warn" : "animate-pulse bg-accent",
          )}
        />
        {statusText}
      </p>

      {savedRun ? (
        <EmptyState title={copy.campaign.savedRunTitle} body={copy.campaign.savedRunBody} />
      ) : status === "connecting" && events.length === 0 ? (
        <>
          <SkeletonTiles count={3} />
          <SkeletonRows rows={4} />
        </>
      ) : (
        <>
          {counters ? <RunCounters counters={counters} from={ZERO} /> : <SkeletonTiles count={3} />}
          {paused && (
            <p className="border border-warn bg-warn-bg px-5 py-3 text-body text-warn">{copy.campaign.paused}</p>
          )}
          {events.length === 0 ? (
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
            <RunLog events={events} running={status === "open"} />
          )}
        </>
      )}

      {status === "done" && (
        <div>
          <Link href={`/c/${id}/competitors`} className={buttonVariants({ variant: "primary", size: "lg" })}>
            {copy.campaign.seeTriggers}
          </Link>
        </div>
      )}
    </div>
  );
}
