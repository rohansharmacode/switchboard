"use client";

import Link from "next/link";
import { use } from "react";
import { ArrowRight, PauseCircle } from "lucide-react";
import { RoiPanel } from "@/components/roi/RoiPanel";
import { RunLog } from "@/components/run/RunLog";
import { RunCounters } from "@/components/run/CounterTile";
import { CreditBurn } from "@/components/run/CreditBurn";
import { StageRail } from "@/components/run/StageRail";
import { useSharedRunStream } from "./RunStreamContext";
import { SkeletonRows, SkeletonTiles } from "@/components/states/Skeletons";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { SectionHeader } from "@/components/ui/section-header";
import { StatusDot } from "@/components/ui/status-dot";
import { Tip } from "@/components/ui/tooltip";
import { isPaymentEvent, useCampaign } from "@/lib/api/queries";
import { copy } from "@/lib/copy";

const ZERO = { keenable_calls: 0, builtwith_lookups: 0, credits_spent: 0 };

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
    <div className="flex flex-col gap-5">
    <RoiPanel roi={campaign?.roi} counters={counters} />
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      {/* Left: the log */}
      <div className="flex min-w-0 flex-col gap-6">
        {paused && (
          <p className="flex items-center gap-3 rounded-card border border-warn/30 bg-warn-bg px-5 py-3 text-body text-warn">
            <PauseCircle aria-hidden className="size-5 shrink-0" />
            {copy.campaign.paused}
          </p>
        )}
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
          <RunLog events={events} running={status === "open"} />
        )}
      </div>

      {/* Right: status, rail, counters, burn */}
      <aside className="flex flex-col gap-6 lg:sticky lg:top-[calc(var(--header-h)+1.5rem)]">
        <div className="glass flex flex-col gap-4 p-5">
          <p role="status" className="flex items-center gap-2.5 text-body font-medium text-ink">
            <StatusDot tone={tone} pulse={status === "open" || status === "connecting"} />
            {statusText}
          </p>
          <div className="h-px bg-rule-faint" />
          <StageRail events={events} done={status === "done"} running={status === "open" && !paused} />
          {status === "done" && (
            <Link
              href={`/c/${id}/competitors`}
              className={cn(buttonVariants({ variant: "primary", size: "lg" }), "group w-full")}
            >
              {copy.campaign.seeTriggers}
              <ArrowRight aria-hidden className="transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </div>

        <section className="flex flex-col gap-3" aria-label={copy.run.countersTitle}>
          <SectionHeader label={copy.run.countersTitle} />
          {counters ? <RunCounters counters={counters} from={ZERO} /> : savedRun ? null : <SkeletonTiles count={3} />}
        </section>

        {!savedRun && (
          <section className="flex flex-col gap-3" aria-label={copy.run.burnTitle}>
            <SectionHeader
              label={copy.run.burnTitle}
              aside={
                <Tip content={copy.run.burnTooltip} side="left">
                  <span className="grid size-5 place-items-center rounded-full border border-rule-soft font-mono text-micro text-ink-3">
                    ?
                  </span>
                </Tip>
              }
            />
            <div className="glass px-5 pt-4 pb-3">
              <CreditBurn events={events} />
            </div>
          </section>
        )}
      </aside>
    </div>
    </div>
  );
}
