"use client";

import { useState, type ReactNode } from "react";
import { notFound } from "next/navigation";
import type { Competitor, Counters, PaymentRequired, RunEvent } from "@/lib/api/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Header } from "@/components/shell/Header";
import { ReplayBadge } from "@/components/shell/ReplayBadge";
import { TestModeBadge } from "@/components/shell/TestModeBadge";
import { WalletBadge } from "@/components/shell/WalletBadge";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { NoHistory } from "@/components/states/NoHistory";
import { SkeletonRows, SkeletonTiles, SkeletonTimeline } from "@/components/states/Skeletons";
import { RunCounters } from "@/components/run/CounterTile";
import { RunLog } from "@/components/run/RunLog";
import { SourceTag } from "@/components/run/SourceTag";
import { CompetitorCard } from "@/components/competitors/CompetitorCard";
import { PaymentDialog, PaymentPanel } from "@/components/wallet/PaymentDialog";

// Sample data for the preview only. Recorded, not live: the page carries a REPLAY badge.

const c = (k: number, b: number, cr: number): Counters => ({ keenable_calls: k, builtwith_lookups: b, credits_spent: cr, credits_refunded: 0 });

const EVENTS: RunEvent[] = [
  { id: "e1", ts: "2026-12-03T10:00:02Z", stage: "competitors", step: "search", message: "Searched for payment platforms that compete with CREEM", source: "keenable", credits_delta: -2, counters: c(1, 0, 2) },
  { id: "e2", ts: "2026-12-03T10:00:05Z", stage: "competitors", step: "rank", message: "Ranked 6 competitors by overlap with the product page", source: "llm", credits_delta: -1, counters: c(1, 0, 3) },
  { id: "e3", ts: "2026-12-03T10:00:09Z", stage: "triggers", step: "time_machine", message: "Compared paddle.com/pricing with the copy from 14 Aug 2026", source: "keenable", credits_delta: -3, counters: c(4, 0, 6) },
  { id: "e4", ts: "2026-12-03T10:00:12Z", stage: "triggers", step: "diff", message: "Found a fee increase from 5% to 6.5% per transaction", source: "llm", credits_delta: -1, counters: c(4, 0, 7) },
  { id: "e5", ts: "2026-12-03T10:00:16Z", stage: "prospects", step: "lookup", message: "Looked up 24 sites that run Paddle checkout", source: "builtwith", credits_delta: -6, counters: c(9, 24, 13) },
  { id: "e6", ts: "2026-12-03T10:00:18Z", stage: "prospects", step: "refund", message: "Refunded 2 credits for 2 sites with no contact page", source: "creem", credits_delta: 2, counters: c(9, 24, 11) },
  { id: "e7", ts: "2026-12-03T10:00:21Z", stage: "evidence", step: "reviews", message: "Collecting public complaints about the new fee", source: "keenable", credits_delta: -4, counters: c(18, 24, 15) },
];

const COMPETITOR: Competitor = {
  name: "Paddle",
  domain: "paddle.com",
  pricing_summary: "Merchant of record. One percentage fee per transaction plus a fixed amount, billed per sale.",
  history_available: true,
  triggers: [
    {
      id: "t1",
      type: "price_increase",
      magnitude_text: "Fee up from 5% to 6.5%",
      effective_date: "2026-09-01",
      before_quote: "5% + 50c per transaction. No monthly fees.",
      after_quote: "6.5% + 50c per transaction. No monthly fees.",
      before_acquired_at: "2026-08-14T09:12:00Z",
      after_acquired_at: "2026-09-03T07:40:00Z",
      source_url: "https://paddle.com/pricing",
      before_snapshot_url: "https://example.com/snap/before",
      after_snapshot_url: "https://example.com/snap/after",
    },
    {
      id: "t2",
      type: "limit_cut",
      magnitude_text: "Free payouts cut from 4 to 1 a month",
      effective_date: "2026-10-15",
      before_quote: "Up to 4 free payouts every month.",
      after_quote: "1 free payout every month. Extra payouts cost $15.",
      before_acquired_at: "2026-09-20T11:00:00Z",
      after_acquired_at: "2026-10-18T08:30:00Z",
      source_url: "https://paddle.com/pricing",
    },
    {
      id: "t3",
      type: "feature_removed",
      magnitude_text: "Custom checkout domain removed from Starter",
      effective_date: null,
      before_quote: "Starter includes a custom checkout domain.",
      after_quote: "Custom checkout domains are available on Growth and above.",
      before_acquired_at: "2026-11-02T10:00:00Z",
      after_acquired_at: "2026-11-24T10:00:00Z",
      source_url: "https://paddle.com/pricing",
    },
  ],
};

const NO_HISTORY: Competitor = {
  name: "Lemon Squeezy",
  domain: "lemonsqueezy.com",
  pricing_summary: "5% + 50c per transaction.",
  history_available: false,
  triggers: [],
};

const PAYMENT: PaymentRequired = {
  error: "payment_required",
  balance: 4,
  required: 30,
  checkout_url: "https://www.creem.io/test/checkout/sample",
  packs: [
    { id: "p100", credits: 100, price: { amount: 900, currency: "EUR" } },
    { id: "p500", credits: 500, price: { amount: 3900, currency: "EUR" } },
    { id: "p2000", credits: 2000, price: { amount: 12900, currency: "EUR" } },
  ],
};

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 border-t border-rule pt-6">
      <div className="flex items-baseline gap-4">
        <h2 className="text-title font-semibold">{title}</h2>
        {note && <p className="text-small text-ink-3">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Swatch({ name, varName }: { name: string; varName: string }) {
  return (
    <div className="flex flex-col border border-rule">
      <span className="h-14" style={{ background: `var(${varName})` }} />
      <span className="label border-t border-rule px-3 py-2">{name}</span>
    </div>
  );
}

export default function DevPage() {
  const [counters, setCounters] = useState<Counters>(EVENTS[EVENTS.length - 1].counters);
  const [open, setOpen] = useState(false);
  const [waiting, setWaiting] = useState(false);

  // Hidden in production unless NEXT_PUBLIC_SHOW_DEV=1.
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_SHOW_DEV !== "1") notFound();

  return (
    <div className="flex flex-col gap-12">
      <div className="flex items-center gap-4">
        <h1 className="text-hero font-semibold tracking-tight">Components</h1>
        <ReplayBadge />
        <p className="ml-auto max-w-[44ch] text-small text-ink-3">
          Every presentational component with recorded sample data, for review and screenshots.
        </p>
      </div>

      <Section title="Tokens" note="One colour per source, three semantic colours, one accent.">
        <div className="grid grid-cols-9 gap-3">
          <Swatch name="Keenable" varName="--src-keenable" />
          <Swatch name="BuiltWith" varName="--src-builtwith" />
          <Swatch name="CREEM" varName="--src-creem" />
          <Swatch name="LLM" varName="--src-llm" />
          <Swatch name="System" varName="--src-system" />
          <Swatch name="Good" varName="--good" />
          <Swatch name="Bad" varName="--bad" />
          <Swatch name="Warn" varName="--warn" />
          <Swatch name="Accent" varName="--accent" />
        </div>
        <div className="flex items-baseline gap-8">
          <span className="num text-hero font-semibold">1,240</span>
          <span className="num text-stat font-semibold">48</span>
          <span className="text-title font-semibold">Title</span>
          <span className="text-lead">Lead text</span>
          <span className="text-body">Body text at 18 px</span>
          <span className="label">Mono label</span>
          <span className="font-serif text-title">1 Sep 2026</span>
        </div>
      </Section>

      <Section title="Shell" note="Header, wallet balance and status badges.">
        <div className="border border-rule">
          <Header balance={1240} replay />
        </div>
        <div className="flex h-14 items-stretch gap-6 border border-rule">
          <WalletBadge balance={1240} />
          <WalletBadge balance={4} low />
          <WalletBadge />
          <div className="ml-auto flex items-center gap-3 pr-4">
            <ReplayBadge />
            <TestModeBadge />
            <Badge variant="good">Refunded</Badge>
            <Badge variant="bad">Failed</Badge>
            <Badge variant="solid">Done</Badge>
          </div>
        </div>
      </Section>

      <Section title="Run" note="Counters tick up when the stream reports new totals.">
        <RunCounters counters={counters} from={c(0, 0, 0)} />
        <div className="flex items-center gap-3">
          <Button
            size="sm"
            onClick={() =>
              setCounters((x) => c(x.keenable_calls + 3, x.builtwith_lookups + 8, x.credits_spent + 5))
            }
          >
            Add sample totals
          </Button>
          <SourceTag source="keenable" />
          <SourceTag source="builtwith" />
          <SourceTag source="creem" />
          <SourceTag source="llm" />
          <SourceTag source="system" />
        </div>
        <RunLog events={EVENTS} running />
      </Section>

      <Section title="Competitors" note="Switch-trigger timeline. Select a date to see the before and after.">
        <CompetitorCard competitor={COMPETITOR} />
        <CompetitorCard competitor={NO_HISTORY} />
      </Section>

      <Section title="Top up" note="The 402 dialog, shown inline. Left: ready. Right: waiting for payment.">
        <div className="grid grid-cols-2 gap-6">
          <div className="border border-rule">
            <PaymentPanel {...PAYMENT} onSimulatePay={() => setWaiting(false)} />
          </div>
          <div className="border border-rule">
            <PaymentPanel {...PAYMENT} waiting onSimulatePay={() => setWaiting(false)} />
          </div>
        </div>
        <div>
          <Button variant="primary" onClick={() => setOpen(true)}>
            Open payment dialog
          </Button>
        </div>
        <PaymentDialog
          {...PAYMENT}
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) setWaiting(false);
          }}
          waiting={waiting}
          onTopUp={() => setWaiting(true)}
          onSimulatePay={() => {
            setWaiting(false);
            setOpen(false);
          }}
        />
      </Section>

      <Section title="States" note="Loading, empty, error and missing history.">
        <div className="grid grid-cols-2 gap-6">
          <SkeletonTiles />
          <SkeletonRows rows={3} />
        </div>
        <SkeletonTimeline />
        <div className="grid grid-cols-2 gap-6">
          <EmptyState
            title="No prospects yet"
            body="Start a run to find customers of the competitors you track."
            action={<Button variant="primary">Start a run</Button>}
          />
          <NoHistory domain="lemonsqueezy.com" />
        </div>
        <ErrorState message="The server did not answer within 10 seconds. Your credits were not charged." onRetry={() => {}} />
      </Section>

      <Section title="Primitives" note="Hand-written shadcn parts on the same tokens.">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary">Primary</Button>
          <Button>Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Reject</Button>
          <Button disabled>Disabled</Button>
          <Input placeholder="https://your-product.com" className="max-w-sm" />
          <Sheet>
            <SheetTrigger asChild>
              <Button>Open sheet</Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Acme Ltd</SheetTitle>
                <SheetDescription>Evidence and tech history.</SheetDescription>
              </SheetHeader>
            </SheetContent>
          </Sheet>
        </div>
        <Tabs defaultValue="run">
          <TabsList>
            <TabsTrigger value="run">Run</TabsTrigger>
            <TabsTrigger value="competitors">Competitors</TabsTrigger>
            <TabsTrigger value="prospects">Prospects</TabsTrigger>
          </TabsList>
          <TabsContent value="run">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company</TableHead>
                  <TableHead>Uses</TableHead>
                  <TableHead className="text-right">Intent</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>Acme Ltd</TableCell>
                  <TableCell>Paddle</TableCell>
                  <TableCell className="num text-right font-semibold">82</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>Northwind</TableCell>
                  <TableCell>Paddle</TableCell>
                  <TableCell className="num text-right font-semibold">64</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TabsContent>
          <TabsContent value="competitors">Competitors tab</TabsContent>
          <TabsContent value="prospects">Prospects tab</TabsContent>
        </Tabs>
      </Section>
    </div>
  );
}
