"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { SkeletonRows } from "@/components/states/Skeletons";
import { useKnownPacks } from "@/components/wallet/packs";
import { useCheckout } from "@/components/wallet/useCheckout";
import { SchemaMismatchError } from "@/lib/api/errors";
import { usePricing, useWallet } from "@/lib/api/queries";
import type { LedgerEntry, Pack } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

const nf = new Intl.NumberFormat("en-US");
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero" });
const time = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "medium" });

function money(p: Pack["price"]) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency }).format(p.amount / 100);
}

function errorText(error: unknown) {
  return error instanceof SchemaMismatchError ? copy.states.schemaMismatch : copy.states.error;
}

function QueryError({ error, onRetry, retrying }: { error: unknown; onRetry: () => void; retrying: boolean }) {
  const text = errorText(error);
  return <ErrorState title={text.title} message={text.body} onRetry={onRetry} retrying={retrying} />;
}

function LedgerRow({ entry, label }: { entry: LedgerEntry; label: string }) {
  const refund = entry.kind === "refund";
  return (
    <TableRow>
      <TableCell className="num whitespace-nowrap text-ink-2">{time.format(new Date(entry.ts))}</TableCell>
      <TableCell>
        {label}
        {refund && <p className="text-small text-good">{copy.wallet.refundNote}</p>}
      </TableCell>
      <TableCell
        className={cn("num text-right font-semibold", entry.kind !== "debit" && "text-good")}
      >
        {signed.format(entry.credits)}
      </TableCell>
      <TableCell>
        <Badge variant={entry.kind === "debit" ? "outline" : "good"}>{copy.wallet.ledgerKinds[entry.kind]}</Badge>
      </TableCell>
    </TableRow>
  );
}

export default function WalletPage() {
  const wallet = useWallet();
  const pricing = usePricing();
  const packs = useKnownPacks();
  const checkout = useCheckout();

  const labels = new Map((pricing.data ?? []).map((p) => [p.action, p.label ?? p.action]));

  return (
    <div className="flex flex-col gap-12">
      <section className="flex flex-col gap-3" aria-labelledby="balance-title">
        <h1 id="balance-title" className="label">
          {copy.wallet.pageTitle}
        </h1>
        {wallet.isPending ? (
          <Skeleton className="h-24 w-64" />
        ) : wallet.isError ? (
          <QueryError error={wallet.error} onRetry={() => void wallet.refetch()} retrying={wallet.isFetching} />
        ) : (
          <p className="flex items-baseline gap-4">
            <span className="num text-hero font-semibold">{nf.format(wallet.data.balance)}</span>
            <span className="text-lead text-ink-2">{copy.wallet.credits}</span>
          </p>
        )}
        <p className="max-w-[60ch] text-body text-ink-2">{copy.wallet.refundExplainer}</p>
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="packs-title">
        <h2 id="packs-title" className="text-title font-semibold">
          {copy.wallet.packsTitle}
        </h2>
        {packs.length === 0 ? (
          <p className="text-body text-ink-2">{copy.wallet.packsUnknown}</p>
        ) : (
          <div className="flex flex-wrap gap-4">
            {packs.map((pack, i) => (
              <Button
                key={pack.id}
                variant={i === 0 ? "primary" : "secondary"}
                size="lg"
                disabled={checkout.isPending}
                onClick={() => void checkout.start(pack.id)}
              >
                {copy.wallet.packButton(pack.credits, money(pack.price))}
              </Button>
            ))}
          </div>
        )}
        {checkout.failed && (
          <p role="alert" className="text-body text-bad">
            {copy.wallet.topUpFailed}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="ledger-title">
        <h2 id="ledger-title" className="text-title font-semibold">
          {copy.wallet.ledgerTitle}
        </h2>
        {wallet.isPending ? (
          <SkeletonRows rows={5} />
        ) : wallet.isError ? (
          <QueryError error={wallet.error} onRetry={() => void wallet.refetch()} retrying={wallet.isFetching} />
        ) : wallet.data.ledger.length === 0 ? (
          <EmptyState
            title={copy.wallet.ledgerEmptyTitle}
            body={copy.wallet.ledgerEmptyBody}
            action={
              <Button asChild variant="primary">
                <Link href="/">{copy.states.empty.action}</Link>
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{copy.wallet.ledgerColumns.time}</TableHead>
                <TableHead>{copy.wallet.ledgerColumns.action}</TableHead>
                <TableHead className="text-right">{copy.wallet.ledgerColumns.credits}</TableHead>
                <TableHead>{copy.wallet.ledgerColumns.kind}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {wallet.data.ledger.map((entry, i) => (
                <LedgerRow
                  key={entry.id ?? `${entry.ts}-${i}`}
                  entry={entry}
                  label={labels.get(entry.action) ?? entry.action}
                />
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="price-title">
        <h2 id="price-title" className="text-title font-semibold">
          {copy.wallet.priceListTitle}
        </h2>
        {pricing.isPending ? (
          <SkeletonRows rows={4} />
        ) : pricing.isError ? (
          <QueryError error={pricing.error} onRetry={() => void pricing.refetch()} retrying={pricing.isFetching} />
        ) : pricing.data.length === 0 ? (
          <EmptyState title={copy.wallet.priceEmptyTitle} body={copy.wallet.priceEmptyBody} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{copy.wallet.priceColumns.action}</TableHead>
                <TableHead className="text-right">{copy.wallet.priceColumns.credits}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pricing.data.map((item) => (
                <TableRow key={item.action}>
                  <TableCell>{item.label ?? item.action}</TableCell>
                  <TableCell className="num text-right font-semibold">{nf.format(item.credits)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
