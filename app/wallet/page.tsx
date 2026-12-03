"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { SkeletonRows, SkeletonTiles } from "@/components/states/Skeletons";
import { TestModeBadge } from "@/components/shell/TestModeBadge";
import { AreaChart, ChartPanel, Donut, KpiRow, KpiTile, MiniRing, foldOther, seriesColor } from "@/components/charts";
import { Panel } from "@/components/wallet/Panel";
import { KindPill, LedgerTable } from "@/components/wallet/LedgerTable";
import { ledgerTotals, runningBalance, spendByStep } from "@/components/wallet/ledgerMath";
import { money } from "@/components/wallet/money";
import { useKnownPacks } from "@/components/wallet/packs";
import { useCheckout } from "@/components/wallet/useCheckout";
import { SchemaMismatchError } from "@/lib/api/errors";
import { usePricing, useWallet } from "@/lib/api/queries";
import type { Wallet } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

const w = copy.wallet;
const d = copy.wallet.dash;
const nf = new Intl.NumberFormat("en-US");
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero" });
const pct = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

function QueryError({ error, onRetry, retrying }: { error: unknown; onRetry: () => void; retrying: boolean }) {
  const text = error instanceof SchemaMismatchError ? copy.states.schemaMismatch : copy.states.error;
  return <ErrorState title={text.title} message={text.body} onRetry={onRetry} retrying={retrying} />;
}

function BalanceHero({ wallet }: { wallet: ReturnType<typeof useWallet> }) {
  const packs = useKnownPacks();
  const checkout = useCheckout();
  const [packId, setPackId] = useState<string | undefined>();
  const pack = packs.find((p) => p.id === packId) ?? packs[0];

  return (
    <section aria-labelledby="balance-title" className="flex flex-col rounded-card border border-rule-soft bg-paper xl:col-span-5">
      <header className="flex min-h-14 items-center justify-between gap-3 border-b border-rule-soft px-5 py-3">
        <h1 id="balance-title" className="text-small font-semibold">
          {w.pageTitle}
        </h1>
        <TestModeBadge />
      </header>
      <div className="flex flex-1 flex-col justify-between gap-5 p-5">
        {wallet.isPending ? (
          <Skeleton className="h-20 w-64" />
        ) : wallet.isError ? (
          <QueryError error={wallet.error} onRetry={() => void wallet.refetch()} retrying={wallet.isFetching} />
        ) : (
          <div className="flex flex-col gap-1">
            <span className="mono-label">{w.balance}</span>
            <p className="flex items-baseline gap-3">
              <span className="num font-mono text-hero leading-none font-medium">{nf.format(wallet.data.balance)}</span>
              <span className="text-lead text-ink-2">{w.credits}</span>
            </p>
            <span className="text-label text-ink-3">{d.balanceSub}</span>
          </div>
        )}

        {packs.length === 0 ? (
          <p className="border border-dashed border-rule px-4 py-3 text-small text-ink-2">{w.packsUnknown}</p>
        ) : (
          <div className="flex flex-col gap-3">
            <span className="mono-label" id="packs-title">
              {w.packsTitle}
            </span>
            <div role="radiogroup" aria-labelledby="packs-title" className="grid border border-rule-soft"
              style={{ gridTemplateColumns: `repeat(${Math.min(packs.length, 3)}, minmax(0, 1fr))` }}
            >
              {packs.slice(0, 3).map((p) => {
                const on = p.id === pack?.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPackId(p.id)}
                    className={cn(
                      "relative flex flex-col items-start gap-0.5 border-r border-rule-soft px-3 py-2.5 text-left last:border-r-0",
                      on ? "bg-accent-soft outline-2 -outline-offset-2 outline-accent" : "bg-paper hover:bg-paper-2",
                    )}
                  >
                    {on && <Check aria-hidden className="absolute top-2 right-2 size-3.5 text-accent" strokeWidth={3} />}
                    <span className="num font-mono text-lead leading-tight font-medium">{nf.format(p.credits)}</span>
                    <span className="num font-mono text-label text-ink-3">{money(p.price)}</span>
                  </button>
                );
              })}
            </div>
            {pack && (
              <Button variant="primary" size="lg" disabled={checkout.isPending} onClick={() => void checkout.start(pack.id)}>
                {w.packButton(pack.credits, money(pack.price))}
              </Button>
            )}
            {checkout.failed && (
              <p role="alert" className="text-small text-bad">
                {w.topUpFailed}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function Dashboard({ data, labels, order }: { data: Wallet; labels: Map<string, string>; order: string[] }) {
  const totals = useMemo(() => ledgerTotals(data.ledger), [data.ledger]);
  const series = useMemo(() => runningBalance(data.ledger, data.balance), [data.ledger, data.balance]);
  const spend = useMemo(
    () =>
      foldOther(spendByStep(data.ledger, order).map((s) => ({ key: s.action, label: labels.get(s.action) ?? s.action, value: s.credits }))).map(
        (s, i) => ({ ...s, color: s.color ?? seriesColor(i) }),
      ),
    [data.ledger, order, labels],
  );
  const points = useMemo(
    () =>
      series.rows.length === 0
        ? []
        : [
            { x: series.rows[0].t, y: series.start, label: d.startLabel },
            ...series.rows.map((r) => ({
              x: r.t,
              y: r.after,
              label: `${labels.get(r.entry.action) ?? r.entry.action} ${signed.format(r.entry.credits)}`,
            })),
          ],
    [series, labels],
  );
  const refundShare = totals.debits > 0 ? totals.refunds / totals.debits : 0;

  return (
    <>
      <KpiRow label={d.kpiRowLabel} className="xl:col-span-7 md:grid-cols-2">
        <KpiTile label={d.kpi.debits} value={nf.format(totals.debits)} unit={w.credits} sub={d.kpi.debitsSub(totals.counts.debit)} />
        <KpiTile
          label={d.kpi.refunds}
          value={nf.format(totals.refunds)}
          unit={w.credits}
          sub={totals.debits > 0 ? `${d.kpi.refundsSub(totals.counts.refund)}, ${d.share(pct.format(refundShare))}` : d.kpi.refundsSub(totals.counts.refund)}
          visual={totals.debits > 0 ? <MiniRing value={refundShare} color="var(--good)" label={d.kpi.refundShare} /> : undefined}
        />
        <KpiTile label={d.kpi.topups} value={nf.format(totals.topups)} unit={w.credits} sub={d.kpi.topupsSub(totals.counts.topup)} />
        <KpiTile label={d.kpi.rows} value={nf.format(data.ledger.length)} sub={d.kpi.rowsSub(totals.campaigns)} />
      </KpiRow>

      <ChartPanel title={d.balanceChart} hint={d.balanceChartSub} className="xl:col-span-8">
        {points.length === 0 ? (
          <p className="py-10 text-body text-ink-2">{d.chartEmpty}</p>
        ) : (
          <AreaChart
            title={d.balanceChart}
            points={points}
            step
            height={240}
            seriesLabel={d.balanceAfter}
            formatX={(ms) => clock.format(new Date(ms))}
          />
        )}
      </ChartPanel>

      <ChartPanel title={d.spendTitle} hint={d.spendSub} className="xl:col-span-4">
        {spend.length === 0 ? (
          <p className="py-10 text-body text-ink-2">{d.spendEmpty}</p>
        ) : (
          <Donut title={d.spendTitle} data={spend} centerLabel={d.spendTotal} />
        )}
      </ChartPanel>

      <Panel
        id="ledger-title"
        title={w.ledgerTitle}
        hint={d.ledgerHint}
        className="xl:col-span-12"
        aside={
          <span className="flex items-center gap-2">
            <KindPill kind="debit" />
            <KindPill kind="refund" />
            <KindPill kind="topup" />
          </span>
        }
      >
        {data.ledger.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title={w.ledgerEmptyTitle}
              body={w.ledgerEmptyBody}
              action={
                <Button asChild variant="primary">
                  <Link href="/">{copy.states.empty.action}</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <LedgerTable rows={series.rows} labels={labels} />
        )}
      </Panel>
    </>
  );
}

export default function WalletPage() {
  const wallet = useWallet();
  const pricing = usePricing();
  const labels = useMemo(() => new Map((pricing.data ?? []).map((p) => [p.action, p.label ?? p.action])), [pricing.data]);
  const order = useMemo(() => (pricing.data ?? []).map((p) => p.action), [pricing.data]);

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <BalanceHero wallet={wallet} />
      {wallet.isPending ? (
        <>
          <div className="xl:col-span-7">
            <SkeletonTiles count={4} />
          </div>
          <div className="xl:col-span-12">
            <SkeletonRows rows={6} />
          </div>
        </>
      ) : wallet.isError ? (
        <div className="xl:col-span-7">
          <QueryError error={wallet.error} onRetry={() => void wallet.refetch()} retrying={wallet.isFetching} />
        </div>
      ) : (
        <Dashboard data={wallet.data} labels={labels} order={order} />
      )}
    </div>
  );
}
