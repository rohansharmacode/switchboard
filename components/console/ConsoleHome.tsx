"use client";

import { useState } from "react";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { Check, ChevronDown, Plus, Zap } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Tip } from "@/components/ui/tooltip";
import { ReplayBadge } from "@/components/shell/ReplayBadge";
import { useKnownCampaignIds, useOpenCampaignId } from "@/components/shell/recent";
import { PRESET_ORDER } from "@/components/start/presets";
import { useCampaign, useCompetitors, useOutreach, usePricing, useProspects, useRunStream, useWallet } from "@/lib/api/queries";
import type { Preset } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { PanelGrid } from "./Widget";
import { KpiStrip } from "./KpiStrip";
import { BalancePanel, FeedPanel, IntentPanel, LedgerPanel, OutreachPanel, SourcesPanel, SpendPanel, TimelinePanel, TopProspectsPanel } from "./panels";
import { CampaignsWidget } from "./widgets";

/** Region-style preset picker, as in a cloud console top bar. */
function PresetSelect({ value, onChange }: { value: Preset; onChange: (p: Preset) => void }) {
  return (
    <DropdownMenu.Root>
      <Tip content={copy.console.presetTooltip} focusable={false} side="bottom">
        <DropdownMenu.Trigger className="flex h-9 items-center gap-2 rounded-box border border-rule-soft bg-paper px-3 text-small hover:border-rule data-[state=open]:border-accent">
          <span className="mono-label">{copy.console.preset}</span>
          <span className="font-medium text-ink">{copy.start.presets[value]}</span>
          <ChevronDown aria-hidden className="size-4 text-ink-3" />
        </DropdownMenu.Trigger>
      </Tip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-[60] min-w-[220px] rounded-card border border-rule-soft bg-paper p-1 shadow-[var(--shadow-pop)]"
        >
          {PRESET_ORDER.map((p) => (
            <DropdownMenu.Item
              key={p}
              onSelect={() => onChange(p)}
              className="flex h-9 cursor-pointer items-center gap-2.5 rounded-box px-2.5 text-small text-ink-2 outline-none data-[highlighted]:bg-accent-soft data-[highlighted]:text-ink"
            >
              <Zap aria-hidden className="size-3.5 text-ink-3" />
              <span className="flex-1">{copy.start.presets[p]}</span>
              {p === value && <Check aria-hidden className="size-4 text-accent" />}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function ConsoleHome() {
  const [preset, setPreset] = useState<Preset>("creem");
  const ids = useKnownCampaignIds();
  const openId = useOpenCampaignId();
  const replay = useCampaign(openId).data?.replay ?? false;
  const campaign = useCampaign(openId).data;
  const wallet = useWallet();
  const pricing = usePricing();
  const prospects = useProspects(openId);
  const drafts = useOutreach(openId);
  const competitors = useCompetitors(openId);
  const stream = useRunStream(openId);
  const streamPending = stream.status === "connecting";
  const href = (tab: string) => `/c/${openId}${tab}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-title font-semibold">{copy.console.title}</h1>
        {campaign && (
          <Link href={href("")} className="truncate rounded-chip border border-rule-soft px-2 py-0.5 font-mono text-label text-ink-2 hover:border-rule hover:text-ink">
            {campaign.product_name} <span className="text-ink-3">{openId}</span>
          </Link>
        )}
        {replay && <ReplayBadge />}
        <div className="ml-auto flex items-center gap-2">
          <PresetSelect value={preset} onChange={setPreset} />
          <Link href={`/new?preset=${preset}`} className={cn(buttonVariants({ variant: "primary", size: "md" }), "h-9")}>
            <Plus aria-hidden />
            {copy.console.create}
          </Link>
        </div>
      </div>

      <KpiStrip
        balance={wallet.data?.balance}
        ledger={wallet.data?.ledger}
        events={stream.events}
        spentRoi={campaign?.roi?.credits_spent}
        prospects={prospects.data}
        drafts={drafts.data}
        competitors={competitors.data}
      />

      <PanelGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-12">
        <BalancePanel
          ledger={wallet.data?.ledger}
          balance={wallet.data?.balance}
          events={stream.events}
          pending={streamPending}
          replay={replay}
          className="md:col-span-2 xl:col-span-8"
        />
        <SpendPanel
          ledger={wallet.data?.ledger}
          events={stream.events}
          prices={pricing.data}
          replay={replay}
          className="md:col-span-2 xl:col-span-4"
        />
        <div className="grid xl:col-span-4">
          <IntentPanel prospects={prospects.data} pending={prospects.isPending} replay={replay} href={href("/prospects")} />
        </div>
        <div className="grid xl:col-span-4">
          <OutreachPanel drafts={drafts.data} pending={drafts.isPending} replay={replay} href={href("/outreach")} />
        </div>
        <div className="grid md:col-span-2 xl:col-span-4">
          <SourcesPanel events={stream.events} pending={streamPending} replay={replay} href={href("")} />
        </div>
        <TimelinePanel
          competitors={competitors.data}
          pending={competitors.isPending}
          replay={replay}
          href={href("/competitors")}
          className="md:col-span-2 xl:col-span-8"
        />
        <FeedPanel
          events={stream.events}
          pending={streamPending}
          replay={replay}
          href={href("")}
          className="md:col-span-2 xl:col-span-4 xl:row-span-2"
        />
        <TopProspectsPanel
          prospects={prospects.data}
          pending={prospects.isPending}
          replay={replay}
          href={href("/prospects")}
          className="md:col-span-2 xl:col-span-8"
        />
        <LedgerPanel ledger={wallet.data?.ledger} prices={pricing.data} pending={wallet.isPending} className="md:col-span-1 xl:col-span-6" />
        <div className="grid md:col-span-1 xl:col-span-6">
          <CampaignsWidget ids={ids} />
        </div>
      </PanelGrid>
    </div>
  );
}
