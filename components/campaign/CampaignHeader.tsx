import { Globe } from "lucide-react";
import type { Campaign } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { StatusDot, type DotTone } from "@/components/ui/status-dot";
import { copy } from "@/lib/copy";
import { RerunButton } from "./RerunButton";

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

const TONE: Record<Campaign["status"], DotTone> = {
  queued: "idle",
  running: "live",
  done: "good",
  failed: "bad",
  paused_payment: "warn",
};

const PILL: Record<Campaign["status"], string> = {
  queued: "border-rule-soft text-ink-2",
  running: "border-accent/30 text-accent",
  done: "border-good/30 text-good",
  failed: "border-bad/30 text-bad",
  paused_payment: "border-warn/30 text-warn",
};

/** Campaign title bar: name, status pill, then id, website and start time as mono meta cells. The replay badge sits in the sticky header crumbs. */
export function CampaignHeader({ campaign }: { campaign: Campaign }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div className="flex min-w-0 items-center gap-3">
        <h1 className="truncate text-title font-semibold">{campaign.product_name}</h1>
        <span
          className={cn(
            "inline-flex h-7 items-center gap-2 rounded-box border bg-panel px-2.5 text-label font-medium",
            PILL[campaign.status],
          )}
        >
          <span className="sr-only">{copy.campaign.statusLabel}: </span>
          <StatusDot tone={TONE[campaign.status]} pulse={campaign.status === "running"} />
          {copy.campaign.status[campaign.status]}
        </span>
      </div>
      <div className="flex flex-wrap items-end gap-3">
      {(campaign.status === "done" || campaign.status === "failed") && <RerunButton campaignId={campaign.id} />}
      <dl className="flex flex-wrap items-stretch divide-x divide-rule-soft overflow-hidden rounded-card border border-rule-soft bg-paper font-mono text-label">
        <div className="flex flex-col gap-0.5 px-3.5 py-1.5">
          <dt className="font-sans text-micro tracking-normal text-ink-3">{copy.campaign.idLabel}</dt>
          <dd className="text-ink-2">{campaign.id}</dd>
        </div>
        {campaign.product_url && (
          <div className="flex flex-col gap-0.5 px-3.5 py-1.5">
            <dt className="font-sans text-micro tracking-normal text-ink-3">{copy.campaign.urlLabel}</dt>
            <dd className="flex items-center gap-1.5">
              <Globe aria-hidden className="size-3.5 text-ink-3" />
              <a href={campaign.product_url} target="_blank" rel="noreferrer" className="text-ink-2 hover:text-accent hover:underline">
                {campaign.product_url.replace(/^https?:\/\//, "")}
              </a>
            </dd>
          </div>
        )}
        {campaign.created_at && (
          <div className="flex flex-col gap-0.5 px-3.5 py-1.5">
            <dt className="font-sans text-micro tracking-normal text-ink-3">{copy.campaign.startedLabel}</dt>
            <dd className="text-ink-2">
              <time dateTime={campaign.created_at}>{dateFmt.format(new Date(campaign.created_at))} UTC</time>
            </dd>
          </div>
        )}
      </dl>
      </div>
    </div>
  );
}
