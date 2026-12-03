"use client";

import type React from "react";

import { BarChart, ChartPanel } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/states/ErrorState";
import { SkeletonRows, SkeletonTiles } from "@/components/states/Skeletons";
import { TestModeBadge } from "@/components/shell/TestModeBadge";
import { money, perCredit } from "@/components/wallet/money";
import { useKnownPacks } from "@/components/wallet/packs";
import { Panel } from "@/components/wallet/Panel";
import { useCheckout } from "@/components/wallet/useCheckout";
import { SchemaMismatchError } from "@/lib/api/errors";
import { usePricing } from "@/lib/api/queries";
import { copy } from "@/lib/copy";

const p = copy.wallet.pricing;
const nf = new Intl.NumberFormat("en-US");

function Packs() {
  const packs = useKnownPacks();
  const checkout = useCheckout();
  return (
    <Panel id="packs-title" title={p.packsTitle} hint={p.packsSub} aside={<TestModeBadge />} className="xl:col-span-12">
      {packs.length === 0 ? (
        <p className="px-4 py-6 text-body text-ink-2">{copy.wallet.packsUnknown}</p>
      ) : (
        <ul
          className="grid grid-cols-1 gap-px bg-rule-soft sm:[grid-template-columns:var(--pack-cols)]"
          style={{ "--pack-cols": `repeat(${Math.min(packs.length, 3)}, minmax(0, 1fr))` } as React.CSSProperties}
        >
          {packs.map((pack) => (
            <li key={pack.id} className="flex flex-col gap-4 bg-paper p-4">
              <div className="flex items-start justify-between gap-3">
                <span className="font-mono text-micro tracking-wide text-ink-3 uppercase">{pack.id}</span>
                <span className="num font-mono text-lead font-semibold text-ink">{money(pack.price)}</span>
              </div>
              <p className="flex items-baseline gap-1.5">
                <span className="num font-mono text-stat leading-none font-semibold tracking-tight">{nf.format(pack.credits)}</span>
                <span className="text-small text-ink-3">{p.creditsUnit}</span>
              </p>
              <p className="num font-mono text-label text-ink-3">{p.perCredit(perCredit(pack))}</p>
              <Button variant="secondary" disabled={checkout.isPending} onClick={() => void checkout.start(pack.id)}>
                {copy.wallet.packButton(pack.credits, money(pack.price))}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {checkout.failed && (
        <p role="alert" className="border-t border-rule-soft px-4 py-3 text-small text-bad">
          {copy.wallet.topUpFailed}
        </p>
      )}
    </Panel>
  );
}

export default function PricingPage() {
  const pricing = usePricing();
  const items = pricing.data ?? [];

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <header className="flex flex-col gap-1 xl:col-span-12">
        <h1 className="text-title font-semibold">{p.title}</h1>
        <p className="text-small text-ink-3">{p.sub}</p>
      </header>

      {pricing.isPending ? (
        <div className="xl:col-span-12">
          <SkeletonRows rows={6} />
        </div>
      ) : pricing.isError ? (
        <div className="xl:col-span-12">
          <ErrorState
            title={(pricing.error instanceof SchemaMismatchError ? copy.states.schemaMismatch : copy.states.error).title}
            message={(pricing.error instanceof SchemaMismatchError ? copy.states.schemaMismatch : copy.states.error).body}
            onRetry={() => void pricing.refetch()}
            retrying={pricing.isFetching}
          />
        </div>
      ) : items.length === 0 ? (
        <p className="rounded-card border border-dashed border-rule bg-paper px-4 py-6 text-body text-ink-2 xl:col-span-12">
          {copy.wallet.priceEmptyBody}
        </p>
      ) : (
        <>
          <Panel
            id="price-table"
            title={p.tableTitle}
            aside={<span className="num font-mono text-label text-ink-3">{p.steps(items.length)}</span>}
            className="xl:col-span-7"
          >
            <table className="w-full border-collapse text-small">
              <thead className="bg-paper-3">
                <tr className="border-b border-rule-soft">
                  <th scope="col" className="mono-label px-4 py-2 text-left">{p.columns.action}</th>
                  <th scope="col" className="mono-label px-3 py-2 text-left">{p.columns.code}</th>
                  <th scope="col" className="mono-label px-4 py-2 text-right">{p.columns.credits}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.action} className="border-b border-rule-faint last:border-b-0 hover:bg-paper-2">
                    <td className="px-4 py-2 text-ink">{item.label ?? item.action}</td>
                    <td className="px-3 py-2 font-mono text-micro text-ink-3">{item.action}</td>
                    <td className="num px-4 py-2 text-right font-mono font-semibold text-ink">{nf.format(item.credits)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <ChartPanel title={p.chartTitle} hint={p.chartSub} className="xl:col-span-5">
            <BarChart
              title={p.chartTitle}
              data={items.map((item) => ({ key: item.action, label: item.label ?? item.action, value: item.credits }))}
            />
          </ChartPanel>
        </>
      )}

      {pricing.isPending ? (
        <div className="xl:col-span-12">
          <SkeletonTiles count={3} />
        </div>
      ) : (
        <Packs />
      )}
    </div>
  );
}
