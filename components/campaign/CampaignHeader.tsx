import type { Campaign } from "@/lib/api/types";
import { Badge } from "@/components/ui/badge";
import { ReplayBadge } from "@/components/shell/ReplayBadge";
import { copy } from "@/lib/copy";

export function CampaignHeader({ campaign }: { campaign: Campaign }) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <h1 className="text-title font-semibold tracking-tight">{campaign.product_name}</h1>
      <Badge variant={campaign.status === "failed" ? "bad" : campaign.status === "done" ? "good" : "accent"}>
        {copy.campaign.status[campaign.status]}
      </Badge>
      {campaign.replay && <ReplayBadge />}
    </div>
  );
}
