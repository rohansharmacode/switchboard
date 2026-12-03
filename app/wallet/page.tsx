"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  Check,
  Plus,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { SkeletonRows } from "@/components/states/Skeletons";
import { TestModeBadge } from "@/components/shell/TestModeBadge";
import { useKnownPacks } from "@/components/wallet/packs";
import { useCheckout } from "@/components/wallet/useCheckout";
import { SchemaMismatchError } from "@/lib/api/errors";
import { usePricing, useWallet } from "@/lib/api/queries";
import type { LedgerEntry, Pack } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

const w = copy.wallet;
const nf = new Intl.NumberFormat("en-US");
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero" });
const time = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function money(p: Pack["price"]) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: p.currency,
  }).format(p.amount / 100);
}

function QueryError({
  error,
  onRetry,
  retrying,
}: {
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
}) {
  const text =
    error instanceof SchemaMismatchError
      ? copy.states.schemaMismatch
      : copy.states.error;
  return (
    <ErrorState
      title={text.title}
      message={text.body}
      onRetry={onRetry}
      retrying={retrying}
    />
  );
}

const KIND: Record<
  LedgerEntry["kind"],
  { icon: LucideIcon; dot: string; amount: string }
> = {
  debit: {
    icon: ArrowDownRight,
    dot: "border-rule-soft bg-paper text-ink-2",
    amount: "text-ink",
  },
  refund: {
    icon: Undo2,
    dot: "border-good/30 bg-[#dcfce7] text-good",
    amount: "text-good",
  },
  topup: {
    icon: Plus,
    dot: "border-accent/30 bg-[#dbeafe] text-accent",
    amount: "text-accent",
  },
};

type Group = { key: string; campaignId: string | null; entries: LedgerEntry[] };

function groupLedger(ledger: LedgerEntry[]): Group[] {
  const groups = new Map<string, Group>();
  for (const e of ledger) {
    const key = e.campaign_id ?? "__account";
    const g = groups.get(key) ?? {
      key,
      campaignId: e.campaign_id ?? null,
      entries: [],
    };
    g.entries.push(e);
    groups.set(key, g);
  }
  return [...groups.values()];
}

const PREVIEW = 8;

function Ledger({
  ledger,
  labels,
}: {
  ledger: LedgerEntry[];
  labels: Map<string, string>;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (key: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return (
    <div className="overflow-hidden rounded-card border border-rule-soft bg-paper">
      <table className="w-full border-collapse text-body">
        <thead className="sr-only">
          <tr>
            <th>{w.ledgerColumns.kind}</th>
            <th>{w.ledgerColumns.time}</th>
            <th>{w.ledgerColumns.action}</th>
            <th>{w.ledgerColumns.credits}</th>
          </tr>
        </thead>
        {groupLedger(ledger).map((g) => {
          const expanded = open.has(g.key);
          // Refunds always stay visible, so a collapsed group never hides one.
          const shown = expanded
            ? g.entries
            : g.entries.filter((e, i) => i < PREVIEW || e.kind !== "debit");
          const hidden = g.entries.length - shown.length;
          return (
            <tbody
              key={g.key}
              className="border-b border-rule-soft last:border-b-0"
            >
              <tr className="bg-paper-3">
                <th
                  colSpan={4}
                  scope="colgroup"
                  className="border-b border-rule-soft px-5 py-2.5 text-left"
                >
                  <span className="flex items-center justify-between gap-3">
                    {g.campaignId ? (
                      <Link
                        href={`/c/${g.campaignId}`}
                        className="font-mono text-label font-medium text-ink hover:text-accent"
                      >
                        {w.campaignGroup(g.campaignId)}
                      </Link>
                    ) : (
                      <span className="font-mono text-label font-medium text-ink">
                        {w.account}
                      </span>
                    )}
                    <span className="num font-mono text-label font-normal text-ink-3">
                      {w.entries(g.entries.length)}
                    </span>
                  </span>
                </th>
              </tr>
              {shown.map((entry, i) => {
                const k = KIND[entry.kind];
                const Icon = k.icon;
                const refund = entry.kind === "refund";
                const last = i === shown.length - 1;
                return (
                  <tr
                    key={entry.id ?? `${entry.ts}-${i}`}
                    className={cn(
                      "group",
                      refund ? "bg-good-bg" : "hover:bg-paper-3",
                    )}
                  >
                    <td className="relative w-[150px] py-3 pr-2 pl-5 align-top">
                      {!last && (
                        <span
                          aria-hidden
                          className="absolute top-10 bottom-0 left-[33px] w-px bg-rule-soft"
                        />
                      )}
                      <span className="flex items-center gap-2.5">
                        <span
                          aria-hidden
                          className={cn(
                            "relative grid size-7 place-items-center rounded-full border",
                            k.dot,
                          )}
                        >
                          <Icon className="size-3.5" />
                        </span>
                        <span
                          className={cn(
                            "text-label font-medium",
                            refund ? "text-good" : "text-ink-2",
                          )}
                        >
                          {w.ledgerKinds[entry.kind]}
                        </span>
                      </span>
                    </td>
                    <td className="num w-[170px] py-3 pr-4 align-top font-mono text-label leading-7 whitespace-nowrap text-ink-3">
                      <time dateTime={entry.ts}>
                        {time.format(new Date(entry.ts))}
                      </time>
                    </td>
                    <td className="py-3 pr-4 align-top text-small leading-7">
                      {labels.get(entry.action) ?? entry.action}
                      {refund && (
                        <p className="text-label leading-snug text-good">
                          {w.refundNote}
                        </p>
                      )}
                    </td>
                    <td
                      className={cn(
                        "num py-3 pr-5 text-right align-top font-mono text-body leading-7 font-semibold",
                        k.amount,
                      )}
                    >
                      {signed.format(entry.credits)}
                    </td>
                  </tr>
                );
              })}
              {(hidden > 0 || expanded) && g.entries.length > PREVIEW && (
                <tr>
                  <td
                    colSpan={4}
                    className="border-t border-rule-soft px-5 py-2"
                  >
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => toggle(g.key)}
                      className="font-mono text-label font-medium text-accent hover:underline"
                    >
                      {expanded ? w.showLess : w.showAll(g.entries.length)}
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

export default function WalletPage() {
  const wallet = useWallet();
  const pricing = usePricing();
  const packs = useKnownPacks();
  const checkout = useCheckout();
  const [packId, setPackId] = useState<string | undefined>();
  const pack = packs.find((p) => p.id === packId) ?? packs[0];

  const labels = new Map(
    (pricing.data ?? []).map((p) => [p.action, p.label ?? p.action]),
  );

  return (
    <div className="flex flex-col gap-8">
      <section
        aria-labelledby="balance-title"
        className="grid overflow-hidden rounded-card border border-rule-soft bg-paper lg:grid-cols-[1fr_1.25fr]"
      >
        <div className="flex flex-col justify-between gap-6 border-b border-rule-soft p-6 lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between gap-3">
            <h1 id="balance-title" className="text-small font-semibold">
              {w.pageTitle}
            </h1>
          </div>
          {wallet.isPending ? (
            <Skeleton className="h-20 w-64" />
          ) : wallet.isError ? (
            <QueryError
              error={wallet.error}
              onRetry={() => void wallet.refetch()}
              retrying={wallet.isFetching}
            />
          ) : (
            <div className="flex flex-col gap-1">
              <span className="label">{w.balance}</span>
              <p className="flex items-baseline gap-3">
                <span className="num font-mono text-[4rem] leading-none font-medium tracking-tight">
                  {nf.format(wallet.data.balance)}
                </span>
                <span className="text-lead text-ink-2">{w.credits}</span>
              </p>
            </div>
          )}
          <p className="flex items-start gap-2 text-small text-ink-2">
            <Undo2 aria-hidden className="mt-0.5 size-4 shrink-0 text-good" />
            {w.refundExplainer}
          </p>
        </div>

        <div className="flex flex-col gap-4 p-6" aria-labelledby="packs-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="packs-title" className="text-small font-semibold">
              {w.packsTitle}
            </h2>
            <TestModeBadge />
          </div>
          {packs.length === 0 ? (
            <p className="rounded-card border border-dashed border-rule px-4 py-6 text-body text-ink-2">
              {w.packsUnknown}
            </p>
          ) : (
            <>
              <div
                role="radiogroup"
                aria-label={w.packsTitle}
                className="grid gap-3"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(packs.length, 3)}, minmax(0, 1fr))`,
                }}
              >
                {packs.map((p) => {
                  const on = p.id === pack?.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setPackId(p.id)}
                      className={cn(
                        "relative flex flex-col items-start gap-1 rounded-card border p-4 text-left transition-colors",
                        on
                          ? "border-accent bg-accent-soft ring-1 ring-accent"
                          : "border-rule-soft bg-paper hover:border-rule hover:bg-paper-3",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "absolute top-3 right-3 grid size-5 place-items-center rounded-full border",
                          on
                            ? "border-accent bg-accent text-white"
                            : "border-rule bg-paper",
                        )}
                      >
                        {on && <Check className="size-3" strokeWidth={3} />}
                      </span>
                      <span className="num font-mono text-title leading-none font-medium">
                        {nf.format(p.credits)}
                      </span>
                      <span className="text-label text-ink-2">{w.credits}</span>
                      <span className="num mt-2 font-mono text-small font-semibold">
                        {money(p.price)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-4">
                {pack && (
                  <Button
                    variant="primary"
                    size="lg"
                    disabled={checkout.isPending}
                    onClick={() => void checkout.start(pack.id)}
                  >
                    {w.packButton(pack.credits, money(pack.price))}
                  </Button>
                )}
                <p className="text-small text-ink-3">{w.choosePack}</p>
              </div>
            </>
          )}
          {checkout.failed && (
            <p role="alert" className="text-body text-bad">
              {w.topUpFailed}
            </p>
          )}
        </div>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[1fr_380px]">
        <section
          className="flex min-w-0 flex-col gap-3"
          aria-labelledby="ledger-title"
        >
          <h2 id="ledger-title" className="text-lead font-semibold">
            {w.ledgerTitle}
          </h2>
          {wallet.isPending ? (
            <SkeletonRows rows={5} />
          ) : wallet.isError ? (
            <QueryError
              error={wallet.error}
              onRetry={() => void wallet.refetch()}
              retrying={wallet.isFetching}
            />
          ) : wallet.data.ledger.length === 0 ? (
            <EmptyState
              title={w.ledgerEmptyTitle}
              body={w.ledgerEmptyBody}
              action={
                <Button asChild variant="primary">
                  <Link href="/">{copy.states.empty.action}</Link>
                </Button>
              }
            />
          ) : (
            <Ledger ledger={wallet.data.ledger} labels={labels} />
          )}
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="price-title">
          <h2 id="price-title" className="text-lead font-semibold">
            {w.priceListTitle}
          </h2>
          {pricing.isPending ? (
            <SkeletonRows rows={4} />
          ) : pricing.isError ? (
            <QueryError
              error={pricing.error}
              onRetry={() => void pricing.refetch()}
              retrying={pricing.isFetching}
            />
          ) : pricing.data.length === 0 ? (
            <EmptyState title={w.priceEmptyTitle} body={w.priceEmptyBody} />
          ) : (
            <div className="overflow-hidden rounded-card border border-rule-soft bg-paper">
              <table className="w-full border-collapse">
                <thead className="bg-paper-3">
                  <tr className="border-b border-rule-soft">
                    <th scope="col" className="label px-5 py-2.5 text-left">
                      {w.priceColumns.action}
                    </th>
                    <th scope="col" className="label px-5 py-2.5 text-right">
                      {w.priceColumns.credits}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pricing.data.map((item) => (
                    <tr
                      key={item.action}
                      className="border-b border-rule-soft last:border-b-0 hover:bg-paper-3"
                    >
                      <td className="px-5 py-2.5">
                        <div className="text-small">
                          {item.label ?? item.action}
                        </div>
                        <div className="font-mono text-[0.6875rem] text-ink-3">
                          {item.action}
                        </div>
                      </td>
                      <td className="num px-5 py-2.5 text-right font-mono text-body font-semibold">
                        {nf.format(item.credits)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-rule-soft bg-paper-3 px-5 py-2 text-label text-ink-3">
                {w.priceHint}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
