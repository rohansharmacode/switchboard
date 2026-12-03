"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Coins, Flame, Mail, Target, UserCheck, Zap } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { Tip } from "@/components/ui/tooltip";
import { useTickUp } from "@/components/ui/use-tick-up";
import type { Competitor, Draft, LedgerEntry, Prospect, RunEvent } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { MiniBars, Ring, Sparkline, VIZ } from "./charts";
import { cumulativeSpend, isQualified, runningBalance } from "./derive";

const nf = new Intl.NumberFormat("en-US");
const k = copy.dash.kpi;

function Num({ value }: { value: number }) {
  return <>{nf.format(useTickUp(value))}</>;
}

type TileProps = {
  icon: LucideIcon;
  label: string;
  value: number | undefined;
  sub: string;
  viz?: ReactNode;
  tone?: "accent" | "warn";
  tooltip?: string;
};

/** One KPI tile: label, big number, a sub-line that says where the number comes from, a small viz. */
export function KpiTile({ icon: Icon, label, value, sub, viz, tone, tooltip }: TileProps) {
  return (
    <div className="flex min-w-0 flex-col gap-3 bg-paper px-4 py-4" aria-label={label} role="group">
      <div className="flex items-center gap-2">
        <span
          aria-hidden
          className={cn(
            "grid size-6 place-items-center rounded-chip",
            tone === "warn" ? "bg-warn-bg text-warn" : "bg-accent-soft text-accent",
          )}
        >
          <Icon className="size-3.5" />
        </span>
        {tooltip ? (
          <Tip content={tooltip} focusable={false}>
            <span className="truncate text-small font-medium text-ink-2">{label}</span>
          </Tip>
        ) : (
          <span className="truncate text-small font-medium text-ink-2">{label}</span>
        )}
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="num font-mono text-[2rem] leading-none font-semibold tracking-[-0.03em] text-ink">
            {value === undefined ? <Skeleton className="h-8 w-16" /> : <Num value={value} />}
          </span>
          <span className="truncate text-label text-ink-3">{sub}</span>
        </div>
        <div className="shrink-0">{viz}</div>
      </div>
    </div>
  );
}

type KpiData = {
  balance?: number;
  ledger?: LedgerEntry[];
  events: RunEvent[];
  spentRoi?: number;
  prospects?: Prospect[];
  drafts?: Draft[];
  competitors?: Competitor[];
};

export function KpiStrip({ balance, ledger, events, spentRoi, prospects, drafts, competitors }: KpiData) {
  const balPoints = ledger && balance !== undefined ? runningBalance(ledger, balance) : [];
  const spend = cumulativeSpend(events);
  const spentStream = events.length ? events[events.length - 1].counters.credits_spent : undefined;
  const spent = spentRoi ?? spentStream;
  const qualified = prospects?.filter(isQualified).length;
  const pending = drafts?.filter((d) => d.status === "pending").length;
  const triggers = competitors?.reduce((n, c) => n + c.triggers.length, 0);
  const withTriggers = competitors?.filter((c) => c.triggers.length > 0).length ?? 0;
  const usedCompetitors = new Set(prospects?.map((p) => p.competitor_used)).size;
  const byType = (competitors ?? []).flatMap((c) => c.triggers).reduce<Record<string, number>>((m, t) => {
    m[t.type] = (m[t.type] ?? 0) + 1;
    return m;
  }, {});
  const typeOrder = ["price_increase", "limit_cut", "feature_removed", "terms_change"] as const;

  return (
    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-card border border-rule-soft bg-rule-soft sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
      <KpiTile
        icon={Coins}
        label={k.balance}
        value={balance}
        sub={ledger ? (ledger.length ? k.balanceSub(ledger.length) : k.balanceNoRows) : k.loading}
        viz={<Sparkline values={balPoints.map((p) => p.y)} />}
        tooltip={copy.console.credits.balanceTooltip}
      />
      <KpiTile
        icon={Flame}
        label={k.spent}
        value={spent}
        sub={spentRoi !== undefined ? k.spentRoi : k.spentSub(events.length)}
        viz={<Sparkline values={spend.map((p) => p.y)} color="var(--viz-2)" />}
      />
      <KpiTile
        icon={Target}
        label={k.prospects}
        value={prospects?.length}
        sub={prospects ? k.prospectsSub(usedCompetitors) : k.loading}
        viz={
          prospects && (
            <MiniBars
              items={[
                { label: "q", value: qualified ?? 0, color: "var(--viz-1)" },
                { label: "o", value: prospects.length - (qualified ?? 0), color: "var(--viz-neutral)" },
              ]}
            />
          )
        }
      />
      <KpiTile
        icon={UserCheck}
        label={k.qualified}
        value={qualified}
        sub={prospects ? k.qualifiedSub(qualified ?? 0, prospects.length) : k.loading}
        viz={prospects && <Ring value={qualified ?? 0} total={prospects.length} color="var(--status-good)" />}
      />
      <KpiTile
        icon={Mail}
        label={k.drafts}
        value={pending}
        sub={drafts ? k.draftsSub(drafts.length) : k.loading}
        viz={drafts && <Ring value={pending ?? 0} total={drafts.length} color="var(--status-warn)" />}
        tone={pending ? "warn" : undefined}
      />
      <KpiTile
        icon={Zap}
        label={k.triggers}
        value={triggers}
        sub={competitors ? k.triggersSub(withTriggers) : k.loading}
        viz={
          competitors && (
            <MiniBars items={typeOrder.map((t, i) => ({ label: t, value: byType[t] ?? 0, color: VIZ[i] }))} />
          )
        }
      />
    </div>
  );
}
