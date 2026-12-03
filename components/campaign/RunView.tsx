"use client";

import Link from "next/link";
import { use } from "react";
import { ArrowRight, PauseCircle } from "lucide-react";
import { RoiPanel } from "@/components/roi/RoiPanel";
import { ActivityFeed } from "@/components/run/ActivityFeed";
import { CreditsPerStage, EventsBySource, RunKpis } from "@/components/run/RunCharts";
import { StageRail } from "@/components/run/StageRail";
import { useSharedRunStream } from "./RunStreamContext";
import { SkeletonRows } from "@/components/states/Skeletons";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { ChartPanel } from "@/components/charts";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { StatusDot } from "@/components/ui/status-dot";
import { isPaymentEvent, useCampaign } from "@/lib/api/queries";
import { copy } from "@/lib/copy";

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
        <p className="flex items-center gap-3 rounded-card border border-warn/30 bg-warn-bg px-5 py-3 text-body text-warn">
          <PauseCircle aria-hidden className="size-5 shrink-0" />
          {copy.campaign.paused}
        </p>
      )}

      <RunKpis events={events} counters={counters} done={status === "done"} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <EventsBySource events={events} />
        <CreditsPerStage events={events} />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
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
        <ChartPanel title={copy.run.railTitle} className="xl:sticky xl:top-[calc(var(--header-h)+1rem)]">
          <p role="status" className="flex items-center gap-2.5 text-body font-medium text-ink">
            <StatusDot tone={tone} pulse={status === "open" || status === "connecting"} />
            {statusText}
          </p>
          <StageRail events={events} done={status === "done"} running={status === "open" && !paused} />
          {status === "done" && (
            <Link href={`/c/${id}/competitors`} className={cn(buttonVariants({ variant: "primary" }), "group w-full")}>
              {copy.campaign.seeTriggers}
              <ArrowRight aria-hidden className="transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </ChartPanel>
      </div>
    </div>
  );
}
