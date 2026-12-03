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
import { Donut, KpiTile, Panel, Ring, StepArea } from "@/components/wallet/charts";
import { KindPill, LedgerTable } from "@/components/wallet/LedgerTable";
import { ledgerTotals, runningBalance, spendByStep, stepColor } from "@/components/wallet/ledgerMath";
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
const time = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });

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
            <div role="radiogroup" aria-labelledby="packs-title" className="grid grid-cols-3 border border-rule-soft">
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
  const spend = useMemo(() => spendByStep(data.ledger, order), [data.ledger, order]);
  const [active, setActive] = useState<string | null>(null);
  const name = (a: string) => labels.get(a) ?? a;

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:col-span-7">
        <KpiTile
          label={d.kpi.debits}
          value={nf.format(totals.debits)}
          sub={d.kpi.debitsSub(totals.counts.debit)}
          tone="var(--ink-2)"
          tip={d.kpi.sumTip}
        />
        <KpiTile
          label={d.kpi.refunds}
          value={nf.format(totals.refunds)}
          sub={
            totals.debits > 0
              ? `${d.kpi.refundsSub(totals.counts.refund)}, ${d.share(pct.format(totals.refunds / totals.debits))}`
              : d.kpi.refundsSub(totals.counts.refund)
          }
          tone="var(--good)"
          tip={d.kpi.refundShare}
          visual={totals.debits > 0 ? <Ring value={totals.refunds / totals.debits} color="var(--good)" /> : undefined}
        />
        <KpiTile
          label={d.kpi.topups}
          value={nf.format(totals.topups)}
          sub={d.kpi.topupsSub(totals.counts.topup)}
          tone="var(--src-creem)"
          tip={d.kpi.sumTip}
        />
        <KpiTile
          label={d.kpi.rows}
          value={nf.format(data.ledger.length)}
          sub={d.kpi.rowsSub(totals.campaigns)}
          tone="var(--accent)"
          tip={d.kpi.rowsTip}
        />
      </div>

      <Panel
        id="balance-chart"
        title={d.balanceChart}
        sub={d.balanceChartSub}
        className="xl:col-span-8"
        bodyClassName="px-3 pt-4 pb-3"
        aside={
          <span className="flex items-center gap-2 text-label text-ink-3">
            <span aria-hidden className="size-2 bg-creem" />
            {w.ledgerKinds.topup}
          </span>
        }
      >
        {series.rows.length === 0 ? (
          <p className="px-2 py-10 text-body text-ink-2">{d.chartEmpty}</p>
        ) : (
          <StepArea
            label={d.balanceChart}
            start={series.start}
            points={series.rows.map((r) => ({ y: r.after, marker: r.entry.kind === "topup" }))}
            axisStart={time.format(new Date(series.rows[0].t))}
            axisEnd={time.format(new Date(series.rows[series.rows.length - 1].t))}
            tooltip={(i) => {
              const r = series.rows[i];
              return (
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-micro opacity-75">{time.format(new Date(r.t))}</span>
                  <span className="flex items-center justify-between gap-3">
                    <span className="truncate">{name(r.entry.action)}</span>
                    <span className="num font-mono font-semibold">{signed.format(r.entry.credits)}</span>
                  </span>
                  <span className="flex items-center justify-between gap-3">
                    <span className="opacity-75">{d.balanceAfter}</span>
                    <span className="num font-mono font-semibold">{nf.format(r.after)}</span>
                  </span>
                </div>
              );
            }}
          />
        )}
      </Panel>

      <Panel id="spend-title" title={d.spendTitle} sub={d.spendSub} className="xl:col-span-4" bodyClassName="flex flex-col gap-4 p-5">
        {spend.length === 0 ? (
          <p className="text-body text-ink-2">{d.spendEmpty}</p>
        ) : (
          <>
            <div className="flex justify-center">
              <Donut
                label={d.spendTitle}
                active={active}
                onActive={setActive}
                slices={spend.map((s) => ({ key: s.action, value: s.credits, color: stepColor(s.action, order) }))}
                center={
                  <span className="flex flex-col items-center">
                    <span className="num font-mono text-title leading-none font-medium">{nf.format(totals.debits)}</span>
                    <span className="text-label text-ink-3">{d.spendTotal}</span>
                  </span>
                }
              />
            </div>
            <ul className="flex flex-col">
              {spend.map((s) => (
                <li
                  key={s.action}
                  onPointerEnter={() => setActive(s.action)}
                  onPointerLeave={() => setActive(null)}
                  className={cn(
                    "grid grid-cols-[auto_1fr_auto_auto] items-center gap-3 border-b border-rule-faint py-1.5 text-small last:border-b-0",
                    active === s.action && "bg-paper-2",
                  )}
                >
                  <span aria-hidden className="size-2.5" style={{ background: stepColor(s.action, order) }} />
                  <span className="truncate text-ink-2">{name(s.action)}</span>
                  <span className="num font-mono text-label text-ink-3">{pct.format(s.credits / Math.max(1, totals.debits))}</span>
                  <span className="num w-12 text-right font-mono font-semibold">{nf.format(s.credits)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      <Panel
        id="ledger-title"
        title={w.ledgerTitle}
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
