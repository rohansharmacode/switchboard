import { Globe } from "lucide-react";
import type { Campaign } from "@/lib/api/types";
import { copy } from "@/lib/copy";

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/** Page title for a campaign. Status and replay live in the sticky header crumbs. */
export function CampaignHeader({ campaign }: { campaign: Campaign }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <h1 className="text-title font-semibold">{campaign.product_name}</h1>
      <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-label text-ink-3">
        <div className="flex items-center gap-2">
          <dt className="sr-only">{copy.campaign.idLabel}</dt>
          <dd className="rounded-chip border border-rule-soft bg-paper-3 px-2 py-0.5 text-ink-2">{campaign.id}</dd>
        </div>
        {campaign.product_url && (
          <div className="flex items-center gap-1.5">
            <dt className="sr-only">{copy.campaign.urlLabel}</dt>
            <Globe aria-hidden className="size-3.5" />
            <dd>
              <a href={campaign.product_url} target="_blank" rel="noreferrer" className="hover:text-accent hover:underline">
                {campaign.product_url.replace(/^https?:\/\//, "")}
              </a>
            </dd>
          </div>
        )}
        {campaign.created_at && (
          <div className="flex items-center gap-1.5">
            <dt>{copy.campaign.startedLabel}</dt>
            <dd>
              <time dateTime={campaign.created_at}>{dateFmt.format(new Date(campaign.created_at))} UTC</time>
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
