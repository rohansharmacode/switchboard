"use client";

import Link from "next/link";
import { ArrowRight, CircleCheck, Coins } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { StatusDot } from "@/components/ui/status-dot";
import { Tip } from "@/components/ui/tooltip";
import { useTickUp } from "@/components/ui/use-tick-up";
import { StatusBadge } from "@/components/prospects/StatusBadge";
import { useCampaign, useCompetitors, useOutreach, usePricing, useProspects, useWallet } from "@/lib/api/queries";
import type { Campaign, Money } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { PATCH_ROW, Widget, WidgetEmpty, WidgetHead, WidgetRows } from "./Widget";

const nf = new Intl.NumberFormat("en-US");
const c = copy.console;

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

function Big({ value }: { value: number }) {
  return <>{nf.format(useTickUp(value))}</>;
}

function money(m: Money): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: m.currency, maximumFractionDigits: 0 }).format(m.amount / 100);
}

const LEDGER_TONE = { debit: "text-ink", refund: "text-good", topup: "text-accent" } as const;

export function CreditsWidget() {
  const wallet = useWallet();
  const rows = wallet.data?.ledger.slice(0, 10) ?? [];
  return (
    <Widget
      title={c.credits.title}
      tooltip={c.credits.balanceTooltip}
      count={wallet.data?.ledger.length}
      href="/wallet"
      className="xl:col-span-4 xl:col-start-1 xl:row-span-2 xl:row-start-1"
    >
      <div className="flex items-end justify-between gap-4 border-b border-rule-faint px-4 py-4">
        <div className="flex flex-col gap-1">
          <span>{c.credits.balance}</span>
          <span className="num font-mono text-stat font-medium text-ink">
            {wallet.data ? <Big value={wallet.data.balance} /> : "-"}
          </span>
        </div>
        <Link href="/wallet" className={buttonVariants({ variant: "primary", size: "sm" })}>
          <Coins aria-hidden />
          {c.credits.topUp}
        </Link>
      </div>
      <p className="mono-label px-4 pt-3 pb-1">{c.credits.ledger}</p>
      {wallet.isPending ? (
        <WidgetRows rows={6} />
      ) : rows.length === 0 ? (
        <WidgetEmpty text={c.credits.empty} />
      ) : (
        <ul className="flex flex-col pb-1">
          {rows.map((e, i) => (
            <li key={e.id ?? `${e.ts}-${i}`} className={cn("flex h-9 items-center gap-3 px-4 text-small", PATCH_ROW)}>
              <time dateTime={e.ts} className="w-[6.5rem] shrink-0 font-mono text-micro text-ink-3">
                {timeFmt.format(new Date(e.ts))}
              </time>
              <span className="min-w-0 flex-1 truncate text-ink-2">{e.action}</span>
              <span className={cn("num font-mono font-semibold", LEDGER_TONE[e.kind])}>
                {e.credits > 0 ? `+${e.credits}` : e.credits}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Widget>
  );
}

const STATUS_TONE: Record<Campaign["status"], "live" | "good" | "warn" | "bad" | "idle"> = {
  queued: "idle",
  running: "live",
  done: "good",
  failed: "bad",
  paused_payment: "warn",
};

const CAMPAIGN_GRID = "grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_6rem_6rem]";

function CampaignRow({ id }: { id: string }) {
  const q = useCampaign(id);
  if (q.isError) return null;
  const cmp = q.data;
  return (
    <Link
      href={`/c/${id}`}
      className={cn("grid h-10 items-center gap-3 border-b border-rule-faint px-4 text-small last:border-b-0", PATCH_ROW, CAMPAIGN_GRID)}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate font-medium text-ink">{cmp?.product_name ?? id}</span>
        <span className="truncate font-mono text-micro text-ink-3">{id}</span>
      </span>
      <span className="flex items-center gap-2 text-ink-2">
        {cmp && <StatusDot tone={STATUS_TONE[cmp.status]} pulse={cmp.status === "running"} />}
        {cmp ? copy.campaign.status[cmp.status] : ""}
        
      </span>
      <span className="num text-right font-mono text-ink">{cmp?.roi ? nf.format(cmp.roi.credits_spent) : "-"}</span>
      <span className="num text-right font-mono text-ink">{cmp?.roi ? nf.format(cmp.roi.qualified_leads) : "-"}</span>
    </Link>
  );
}

export function CampaignsWidget({ ids }: { ids: string[] }) {
  const col = c.campaigns.columns;
  return (
    <Widget title={c.campaigns.title} tooltip={c.campaigns.tooltip} count={ids.length}>
      <WidgetHead className={CAMPAIGN_GRID}>
        <span>{col.name}</span>
        <span>{col.status}</span>
        <span className="text-right">{col.spent}</span>
        <span className="text-right">{col.qualified}</span>
      </WidgetHead>
      {ids.length === 0 ? <WidgetEmpty text={c.campaigns.empty} /> : ids.map((id) => <CampaignRow key={id} id={id} />)}
    </Widget>
  );
}

export function TriggersWidget({ campaignId, replay }: { campaignId: string; replay: boolean }) {
  const q = useCompetitors(campaignId);
  const feed = (q.data ?? [])
    .flatMap((comp) => comp.triggers.map((t) => ({ ...t, competitor: comp.name })))
    .sort((a, b) => (b.after_acquired_at ?? b.before_acquired_at ?? b.effective_date ?? "").localeCompare(a.after_acquired_at ?? a.before_acquired_at ?? a.effective_date ?? ""))
    .slice(0, 6);
  return (
    <Widget
      title={c.triggers.title}
      tooltip={c.triggers.tooltip}
      count={q.data ? feed.length : undefined}
      href={`/c/${campaignId}/competitors`}
      replay={replay}
    >
      {q.isPending ? (
        <WidgetRows />
      ) : feed.length === 0 ? (
        <WidgetEmpty text={c.triggers.empty} />
      ) : (
        <ul>
          {feed.map((t) => (
            <li
              key={t.id}
              className={cn("grid h-10 grid-cols-[6.5rem_7.5rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-rule-faint px-4 text-small last:border-b-0", PATCH_ROW)}
            >
              <time dateTime={t.after_acquired_at ?? t.before_acquired_at ?? t.effective_date ?? undefined} className="font-mono text-label text-ink-3">
                {dateFmt.format(new Date(t.after_acquired_at ?? t.before_acquired_at ?? `${t.effective_date ?? "1970-01-01"}T00:00:00Z`))}
              </time>
              <span className="truncate font-semibold text-ink">{t.competitor}</span>
              <span className="truncate text-ink-2">{t.magnitude_text}</span>
              <span className="inline-flex items-center gap-1.5 rounded-chip border border-rule-soft px-2 py-0.5 text-label text-ink-2">
                <span aria-hidden className="size-1.5 rounded-[2px] bg-bad" />
                {copy.competitors.triggerTypes[t.type]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Widget>
  );
}

const PROSPECT_GRID = "grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_7rem_6.5rem]";

export function ProspectsWidget({ campaignId, replay }: { campaignId: string; replay: boolean }) {
  const q = useProspects(campaignId);
  const top = [...(q.data ?? [])].sort((a, b) => b.intent_score - a.intent_score).slice(0, 5);
  const col = c.prospects.columns;
  return (
    <Widget
      title={c.prospects.title}
      tooltip={c.prospects.tooltip}
      count={q.data?.length}
      href={`/c/${campaignId}/prospects`}
      replay={replay}
    >
      <WidgetHead className={PROSPECT_GRID}>
        <span>{col.company}</span>
        <span>{col.competitor}</span>
        <span>{col.score}</span>
        <span>{col.status}</span>
      </WidgetHead>
      {q.isPending ? (
        <WidgetRows />
      ) : top.length === 0 ? (
        <WidgetEmpty text={c.prospects.empty} />
      ) : (
        top.map((p) => (
          <div key={p.id} className={cn("grid h-10 items-center gap-3 border-b border-rule-faint px-4 text-small last:border-b-0", PATCH_ROW, PROSPECT_GRID)}>
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate font-medium text-ink">{p.company}</span>
            </span>
            <span className="truncate text-ink-2">{p.competitor_used}</span>
            <span className="flex items-center gap-2">
              <span className="num w-7 font-mono font-semibold text-ink">{p.intent_score}</span>
              <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-2">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${p.intent_score}%` }} />
              </span>
            </span>
            <span>
              <StatusBadge status={p.status} />
            </span>
          </div>
        ))
      )}
    </Widget>
  );
}

export function OutreachWidget({ campaignId, replay }: { campaignId: string; replay: boolean }) {
  const q = useOutreach(campaignId);
  const pending = q.data?.filter((d) => d.status === "pending").length;
  return (
    <Widget title={c.outreach.title} tooltip={c.outreach.tooltip} count={q.data?.length} href={`/c/${campaignId}/outreach`} replay={replay}>
      <div className="flex flex-1 flex-col justify-between gap-4 p-4">
        <div className="flex flex-col gap-1">
          <span>{c.outreach.pending}</span>
          <span className="num font-mono text-stat font-medium text-ink">
            {pending === undefined ? "-" : <Big value={pending} />}
          </span>
        </div>
        <Link href={`/c/${campaignId}/outreach`} className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "group w-full")}>
          <CircleCheck aria-hidden className="text-accent" />
          {c.outreach.approve}
          <ArrowRight aria-hidden className="ml-auto transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </Widget>
  );
}

export function RoiWidget({ campaignId, replay }: { campaignId: string; replay: boolean }) {
  const roi = useCampaign(campaignId).data?.roi;
  const cells: { label: string; value?: string }[] = [
    { label: copy.roi.creditsSpent, value: roi ? nf.format(roi.credits_spent) : undefined },
    { label: c.roi.qualified, value: roi ? nf.format(roi.qualified_leads) : undefined },
    {
      label: copy.roi.costPerQualifiedLead,
      value: roi?.cost_per_qualified_lead != null ? nf.format(roi.cost_per_qualified_lead) : undefined,
    },
    { label: copy.roi.pipelineValue, value: roi?.pipeline_value ? money(roi.pipeline_value) : undefined },
  ];
  return (
    <Widget title={c.roi.title} tooltip={c.roi.tooltip} href={`/c/${campaignId}`} replay={replay}>
      <dl className="grid flex-1 grid-cols-2">
        {cells.map((cell, i) => (
          <div key={cell.label} className={cn("flex flex-col justify-center gap-1 px-4 py-3", i % 2 === 1 && "border-l border-rule-faint", i > 1 && "border-t border-rule-faint")}>
            <dt className="truncate text-label text-ink-3">
              {cell.label}
              {i === 3 && roi?.pipeline_value_is_estimate && roi.pipeline_value && (
                <span className="ml-1.5 font-mono text-micro text-warn">{copy.roi.estimate}</span>
              )}
            </dt>
            <dd className={cn(cell.value ? "num font-mono text-title font-medium text-ink" : "text-small text-ink-3")}>
              {cell.value ?? c.notReported}
            </dd>
          </div>
        ))}
      </dl>
    </Widget>
  );
}

export function PriceListWidget({ full = false }: { full?: boolean }) {
  const q = usePricing();
  return (
    <Widget
      title={c.prices.title}
      tooltip={c.prices.tooltip}
      count={q.data?.length}
      href={full ? undefined : "/pricing"}
      className={full ? undefined : "xl:col-span-4 xl:col-start-1 xl:row-span-2 xl:row-start-3"}
    >
      {q.isPending ? (
        <WidgetRows rows={6} />
      ) : !q.data || q.data.length === 0 ? (
        <WidgetEmpty text={copy.start.priceListEmpty} />
      ) : (
        <ul>
          {q.data.map((item) => (
            <li key={item.action} className="flex h-9 items-center gap-3 border-b border-rule-faint px-4 text-small last:border-b-0">
              <Tip content={item.action} focusable={false}>
                <span className="min-w-0 flex-1 truncate text-ink-2">{item.label ?? item.action}</span>
              </Tip>
              {full && <span className="font-mono text-micro text-ink-3">{item.action}</span>}
              <span className="num ml-auto w-10 text-right font-mono font-semibold text-ink">{item.credits}</span>
            </li>
          ))}
        </ul>
      )}
    </Widget>
  );
}
