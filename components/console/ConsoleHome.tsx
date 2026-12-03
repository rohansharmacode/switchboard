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
import { useCampaign } from "@/lib/api/queries";
import type { Preset } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { PanelGrid } from "./Widget";
import { CampaignsWidget, CreditsWidget, OutreachWidget, PriceListWidget, ProspectsWidget, RoiWidget, TriggersWidget } from "./widgets";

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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-title font-semibold">{copy.console.title}</h1>
        {replay && <ReplayBadge />}
        <div className="ml-auto flex items-center gap-2">
          <PresetSelect value={preset} onChange={setPreset} />
          <Link href={`/new?preset=${preset}`} className={cn(buttonVariants({ variant: "primary", size: "md" }), "h-9")}>
            <Plus aria-hidden />
            {copy.console.create}
          </Link>
        </div>
      </div>

      <PanelGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-12">
        <CreditsWidget />
        <div className="grid xl:col-span-8 xl:col-start-5 xl:row-start-1">
          <CampaignsWidget ids={ids} />
        </div>
        <div className="grid xl:col-span-4 xl:col-start-5 xl:row-start-2">
          <OutreachWidget campaignId={openId} replay={replay} />
        </div>
        <div className="grid xl:col-span-4 xl:col-start-9 xl:row-start-2">
          <RoiWidget campaignId={openId} replay={replay} />
        </div>
        <PriceListWidget />
        <div className="grid xl:col-span-8 xl:col-start-5 xl:row-start-3">
          <TriggersWidget campaignId={openId} replay={replay} />
        </div>
        <div className="grid md:col-span-2 xl:col-span-8 xl:col-start-5 xl:row-start-4">
          <ProspectsWidget campaignId={openId} replay={replay} />
        </div>
      </PanelGrid>
    </div>
  );
}
