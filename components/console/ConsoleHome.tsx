"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { Check, ChevronDown, Coins, Plus, Zap } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Tip } from "@/components/ui/tooltip";
import { ReplayBadge } from "@/components/shell/ReplayBadge";
import { useOpenCampaignId } from "@/components/shell/recent";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/states/EmptyState";
import { useTickUp } from "@/components/ui/use-tick-up";
import { PRESET_ORDER } from "@/components/start/presets";
import { useCampaign, useCompetitors, useProspects, useWallet } from "@/lib/api/queries";
import type { Preset } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { CompetitorCard } from "./CompetitorCard";
import { isToTake, summarize } from "./derive";

const h = copy.home;
const nf = new Intl.NumberFormat("en-US");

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

// Day counts need the clock. Read it once on the client; the server renders without it.
let clientNow: number | undefined;
const noop = () => () => {};
function useNow(): number | null {
  return useSyncExternalStore(
    noop,
    () => (clientNow ??= Date.now()),
    () => null,
  );
}

function Kpi({ label, value, sub, action }: { label: string; value: number | undefined; sub: string; action?: React.ReactNode }) {
  const shown = useTickUp(value ?? 0, 0);
  return (
    <div role="group" aria-label={label} className="flex min-w-0 flex-col gap-2 bg-panel px-4 py-4">
      <span className="truncate text-small font-medium text-ink-2">{label}</span>
      <div className="flex items-end justify-between gap-3">
        <span className="num font-mono text-[2rem] leading-none font-semibold tracking-[-0.03em] text-ink">
          {value === undefined ? <Skeleton className="h-8 w-14" /> : nf.format(shown)}
        </span>
        {action}
      </div>
      <span className="truncate text-label text-ink-3">{sub}</span>
    </div>
  );
}

export function ConsoleHome() {
  const [preset, setPreset] = useState<Preset>("creem");
  const openId = useOpenCampaignId();
  const campaignQuery = useCampaign(openId);
  const campaign = campaignQuery.data;
  const replay = campaign?.replay ?? false;
  const wallet = useWallet();
  const prospects = useProspects(openId);
  const competitors = useCompetitors(openId);
  const now = useNow();

  const list = competitors.data ?? [];
  const rows = prospects.data ?? [];
  const summaries = now === null ? [] : summarize(list, rows, now);
  const open = summaries.filter((s) => s.status === "act_now" || s.status === "open").length;
  const actNow = summaries.filter((s) => s.status === "act_now").length;
  // No campaign yet (or the remembered one is gone): show zeros and a start button, not skeletons.
  const noCampaign = !openId || campaignQuery.isError || competitors.isError || prospects.isError;
  const ready = noCampaign || (competitors.data && prospects.data && now !== null);
  const k = h.kpi;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-title font-semibold">{h.title}</h1>
            {campaign && (
              <Link
                href={`/c/${openId}`}
                className="truncate rounded-[var(--radius)] border border-line px-2 py-0.5 font-mono text-label text-ink-2 hover:border-line-strong hover:text-ink"
              >
                {campaign.product_name} <span className="text-ink-3">{openId}</span>
              </Link>
            )}
            {replay && <ReplayBadge />}
          </div>
          <p className="text-small text-ink-2">{h.subtitle}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <PresetSelect value={preset} onChange={setPreset} />
          <Link href={`/new?preset=${preset}`} className={cn(buttonVariants({ variant: "primary", size: "md" }), "h-9")}>
            <Plus aria-hidden />
            {copy.console.create}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] border border-line bg-line lg:grid-cols-4">
        <Kpi
          label={k.competitors}
          value={noCampaign ? 0 : competitors.data?.length}
          sub={k.competitorsSub(list.filter((c) => c.history_available).length)}
        />
        <Kpi label={k.windows} value={noCampaign ? 0 : ready ? open : undefined} sub={k.windowsSub(actNow)} />
        <Kpi label={k.prospects} value={noCampaign ? 0 : prospects.data ? rows.filter(isToTake).length : undefined} sub={k.prospectsSub(rows.length)} />
        <Kpi
          label={k.credits}
          value={wallet.data?.balance}
          sub={k.creditsSub(wallet.data?.ledger.length ?? 0)}
          action={
            <Link href="/wallet" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              <Coins aria-hidden />
              {k.topUp}
            </Link>
          }
        />
      </div>

      {noCampaign ? (
        <EmptyState
          icon={Zap}
          title="No campaigns yet"
          body="Start a campaign to find competitors with a price change and the customers it pushed out."
          action={
            <Link href={`/new?preset=${preset}`} className={buttonVariants({ variant: "primary", size: "md" })}>
              <Plus aria-hidden />
              {copy.console.create}
            </Link>
          }
        />
      ) : !ready ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[26rem] rounded-[var(--radius)]" />
          ))}
        </div>
      ) : summaries.length === 0 ? (
        <p className="rounded-[var(--radius)] border border-line bg-panel px-4 py-8 text-small text-ink-3">{h.empty}</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {summaries.map((s, i) => (
            <CompetitorCard
              key={s.competitor.domain}
              s={s}
              index={i}
              href={`/c/${openId}/competitors?c=${encodeURIComponent(s.competitor.domain)}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
