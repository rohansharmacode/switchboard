"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { StatusBadge } from "@/components/prospects/StatusBadge";
import { SOURCE_ICON, SOURCE_LABEL, SOURCE_TEXT, SOURCE_TINT } from "@/components/run/source";
import type { Competitor, Draft, LedgerEntry, PriceItem, Prospect, RunEvent, Source } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { AreaChart, BarChart, Donut, Heatmap, TipRow, VIZ, type DonutSlice } from "./charts";
import {
  cumulativeSpend,
  DRAFT_ORDER,
  draftCounts,
  foldSlices,
  initials,
  intentBands,
  MATRIX_STAGES,
  runningBalance,
  SOURCE_ORDER,
  sourceStageMatrix,
  spendByAction,
  spendByStep,
  triggerTimeline,
  type TimelineTrigger,
} from "./derive";
import { PATCH_ROW, Widget, WidgetEmpty, WidgetHead, WidgetRows } from "./Widget";

const nf = new Intl.NumberFormat("en-US");
const d = copy.dash;
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });
const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });
const fullDay = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const signed = (n: number) => (n > 0 ? `+${nf.format(n)}` : nf.format(n));

/** Chart colour per source: the validated categorical slots, system in neutral. */
export const SOURCE_VIZ: Record<Source, string> = {
  keenable: "var(--viz-1)",
  creem: "var(--viz-2)",
  builtwith: "var(--viz-3)",
  llm: "var(--viz-6)",
  system: "var(--viz-neutral)",
};

function Sub({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-micro text-ink-3">{children}</span>;
}

/* Credit balance over time, or run spend while the ledger is empty. */

export function BalancePanel({
  ledger,
  balance,
  events,
  pending,
  replay,
  className,
}: {
  ledger?: LedgerEntry[];
  balance?: number;
  events: RunEvent[];
  pending: boolean;
  replay: boolean;
  className?: string;
}) {
  const hasLedger = !!ledger && ledger.length > 0 && balance !== undefined;
  if (hasLedger) {
    const pts = runningBalance(ledger, balance);
    return (
      <Widget title={d.balance.title} tooltip={d.balance.tooltip} count={ledger.length} href="/wallet" className={className}>
        <div className="px-4 pt-3 pb-2">
          <AreaChart
            height={300}
            ariaLabel={d.balance.aria(ledger.length)}
            xLabels={[d.balance.start, d.balance.now]}
            points={pts.map((p) => ({
              y: p.y,
              tip: (
                <>
                  <p className="mb-1 font-mono text-micro text-ink-3">{p.i === 0 ? d.balance.start : `${dayFmt.format(new Date(p.ts))} ${timeFmt.format(new Date(p.ts))}`}</p>
                  {p.label && <p className="mb-1 truncate font-medium text-ink">{p.label}</p>}
                  <TipRow color="var(--viz-1)" label={d.balance.after} value={nf.format(p.y)} />
                  {p.i > 0 && <TipRow label={d.balance.change} value={signed(p.delta)} />}
                </>
              ),
            }))}
          />
        </div>
      </Widget>
    );
  }
  const pts = cumulativeSpend(events);
  return (
    <Widget title={d.runSpend.title} tooltip={d.runSpend.tooltip} count={pts.length || undefined} replay={replay} className={className}>
      <div className="px-4 pt-3 pb-2">
        {pending && pts.length === 0 ? (
          <WidgetRows rows={4} />
        ) : pts.length === 0 ? (
          <WidgetEmpty text={d.runSpend.empty} />
        ) : (
          <AreaChart
            height={300}
            ariaLabel={d.runSpend.aria(pts.length)}
            xLabels={[d.runSpend.first, d.runSpend.last]}
            color="var(--viz-2)"
            points={pts.map((p) => ({
              y: p.y,
              tip: (
                <>
                  <p className="mb-1 max-w-[16rem] truncate font-medium text-ink">{p.label}</p>
                  <TipRow color="var(--viz-2)" label={d.runSpend.spent} value={nf.format(p.y)} />
                  <TipRow label={d.runSpend.step} value={signed(p.delta)} />
                </>
              ),
            }))}
          />
        )}
      </div>
    </Widget>
  );
}

/* Spend by step: donut. */

export function SpendPanel({
  ledger,
  events,
  prices,
  replay,
  className,
}: {
  ledger?: LedgerEntry[];
  events: RunEvent[];
  prices?: PriceItem[];
  replay: boolean;
  className?: string;
}) {
  const debits = ledger?.filter((e) => e.kind === "debit") ?? [];
  const fromLedger = debits.length > 0;
  const raw = fromLedger ? spendByAction(debits, prices) : spendByStep(events, prices);
  const slices: DonutSlice[] = foldSlices(raw, VIZ.length, d.other).map((s, i) => ({ ...s, color: VIZ[i] }));
  const total = slices.reduce((n, s) => n + s.value, 0);
  const runEvents = events.filter((e) => e.credits_delta < 0).length;
  return (
    <Widget
      title={d.spend.title}
      tooltip={d.spend.tooltip}
      replay={!fromLedger && replay}
      actions={<Sub>{fromLedger ? d.spend.fromLedger(debits.length) : d.spend.fromRun(runEvents)}</Sub>}
      className={className}
    >
      <div className="flex flex-1 items-center p-4">
        {slices.length === 0 ? (
          <WidgetEmpty text={d.spend.empty} />
        ) : (
          <Donut slices={slices} centerValue={nf.format(total)} centerLabel={d.spend.center} ariaLabel={d.spend.aria} />
        )}
      </div>
    </Widget>
  );
}

/* Prospect intent: bars per score band. */

export function IntentPanel({ prospects, pending, replay, href }: { prospects?: Prospect[]; pending: boolean; replay: boolean; href: string }) {
  const bands = intentBands(prospects ?? []);
  return (
    <Widget title={d.intent.title} tooltip={d.intent.tooltip} count={prospects?.length} href={href} replay={replay}>
      <div className="px-4 pt-2 pb-3">
        {pending ? (
          <WidgetRows rows={4} />
        ) : !prospects?.length ? (
          <WidgetEmpty text={d.intent.empty} />
        ) : (
          <BarChart
            ariaLabel={d.intent.aria}
            bars={bands.map((b) => ({ label: b.label, value: b.value, highlight: b.qualified > 0 }))}
            tip={(b) => {
              const band = bands.find((x) => x.label === b.label);
              return (
                <>
                  <p className="mb-1 font-mono text-micro text-ink-3">
                    {d.intent.band} {b.label}
                  </p>
                  <TipRow color="var(--viz-1)" label={d.intent.prospects} value={nf.format(b.value)} />
                  <TipRow label={d.intent.qualified} value={nf.format(band?.qualified ?? 0)} />
                </>
              );
            }}
          />
        )}
      </div>
    </Widget>
  );
}

/* Outreach status: donut in status colours. */

const DRAFT_COLOR: Record<Draft["status"], string> = {
  pending: "var(--status-warn)",
  approved: "var(--status-good)",
  queued: "var(--status-info)",
  rejected: "var(--status-bad)",
};

export function OutreachPanel({ drafts, pending, replay, href }: { drafts?: Draft[]; pending: boolean; replay: boolean; href: string }) {
  const counts = draftCounts(drafts ?? []);
  const slices = DRAFT_ORDER.map((s) => ({ key: s, label: d.outreach.statuses[s], value: counts[s], color: DRAFT_COLOR[s] }));
  return (
    <Widget title={d.outreach.title} tooltip={d.outreach.tooltip} count={drafts?.length} href={href} replay={replay}>
      <div className="flex flex-1 items-center p-4">
        {pending ? (
          <WidgetRows rows={4} />
        ) : !drafts?.length ? (
          <WidgetEmpty text={d.outreach.empty} />
        ) : (
          <Donut slices={slices} centerValue={nf.format(drafts.length)} centerLabel={d.outreach.center} ariaLabel={d.outreach.aria} size={148} />
        )}
      </div>
    </Widget>
  );
}

/* Run activity: source x stage heatmap with per-source totals. */

export function SourcesPanel({ events, pending, replay, href }: { events: RunEvent[]; pending: boolean; replay: boolean; href: string }) {
  const m = sourceStageMatrix(events);
  const rows = SOURCE_ORDER.map((s) => {
    const Icon = SOURCE_ICON[s];
    return {
      key: s,
      label: (
        <span className="flex min-w-0 items-center gap-1.5">
          <span aria-hidden className={cn("grid size-5 place-items-center rounded-[5px]", SOURCE_TINT[s], SOURCE_TEXT[s])}>
            <Icon className="size-3" />
          </span>
          <span className="truncate">{SOURCE_LABEL[s]}</span>
          <span className="num ml-auto pr-2 font-mono text-micro text-ink-3">{m.totals[s]}</span>
        </span>
      ),
    };
  });
  const cols = MATRIX_STAGES.map((s) => ({ key: s, label: copy.run.stages[s as keyof typeof copy.run.stages] }));
  return (
    <Widget title={d.sources.title} tooltip={d.sources.tooltip} count={events.length || undefined} href={href} replay={replay}>
      <div className="p-4">
        {pending && events.length === 0 ? (
          <WidgetRows rows={5} />
        ) : events.length === 0 ? (
          <WidgetEmpty text={d.sources.empty} />
        ) : (
          <Heatmap
            ariaLabel={d.sources.aria}
            rows={rows}
            cols={cols}
            values={m.rows}
            max={m.max}
            cellTip={(r, c) => d.sources.cell(m.rows[r][c], SOURCE_LABEL[SOURCE_ORDER[r]], cols[c].label)}
          />
        )}
      </div>
    </Widget>
  );
}

/* Switch trigger timeline: one lane per competitor. */

const TYPE_ORDER = ["price_increase", "limit_cut", "feature_removed", "terms_change"] as const;
const TYPE_COLOR: Record<(typeof TYPE_ORDER)[number], string> = {
  price_increase: VIZ[0],
  limit_cut: VIZ[1],
  feature_removed: VIZ[2],
  terms_change: VIZ[3],
};

export function TimelinePanel({
  competitors,
  pending,
  replay,
  href,
  className,
}: {
  competitors?: Competitor[];
  pending: boolean;
  replay: boolean;
  href: string;
  className?: string;
}) {
  const [hover, setHover] = useState<TimelineTrigger | null>(null);
  const tl = triggerTimeline(competitors ?? []);
  const total = tl?.rows.reduce((n, r) => n + r.triggers.length, 0);
  const pct = (t: number) => (tl ? ((t - tl.min) / (tl.max - tl.min || 1)) * 100 : 0);
  const months: number[] = [];
  if (tl) {
    const dt = new Date(tl.min);
    let m = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1);
    while (m <= tl.max) {
      months.push(m);
      const x = new Date(m);
      m = Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 1);
    }
  }
  return (
    <Widget title={d.timeline.title} tooltip={d.timeline.tooltip} count={total} href={href} replay={replay} className={className}>
      <div className="flex flex-col gap-3 p-4">
        {pending ? (
          <WidgetRows rows={4} />
        ) : !tl ? (
          <WidgetEmpty text={d.timeline.empty} />
        ) : (
          <>
            <ul className="flex flex-wrap gap-x-4 gap-y-1">
              {TYPE_ORDER.map((t) => (
                <li key={t} className="flex items-center gap-1.5 text-label text-ink-2">
                  <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: TYPE_COLOR[t] }} />
                  {copy.competitors.triggerTypes[t]}
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3">
              <span />
              <div className="relative h-5 border-b border-rule-faint">
                {months.map((m) => (
                  <span key={m} className="absolute -translate-x-1/2 font-mono text-micro text-ink-3" style={{ left: `${pct(m)}%` }}>
                    {dayFmt.format(new Date(m))}
                  </span>
                ))}
              </div>
              {tl.rows.map((r) => (
                <div key={r.domain} className="contents">
                  <span className="flex h-10 min-w-0 flex-col justify-center border-b border-rule-faint">
                    <span className="truncate text-small font-medium text-ink">{r.name}</span>
                    <span className="truncate font-mono text-micro text-ink-3">{r.domain}</span>
                  </span>
                  <div className="relative h-10 border-b border-rule-faint">
                    {months.map((m) => (
                      <span key={m} aria-hidden className="absolute inset-y-0 w-px bg-rule-faint" style={{ left: `${pct(m)}%` }} />
                    ))}
                    {r.triggers.map((t) => {
                      const a = pct(Date.parse(t.before_acquired_at));
                      const b = pct(Date.parse(t.after_acquired_at));
                      const eff = t.effective_date ? pct(Date.parse(`${t.effective_date}T00:00:00Z`)) : null;
                      const color = TYPE_COLOR[t.type];
                      const label = `${r.name}: ${t.magnitude_text}`;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          aria-label={label}
                          onPointerEnter={() => setHover(t)}
                          onPointerLeave={() => setHover(null)}
                          onFocus={() => setHover(t)}
                          onBlur={() => setHover(null)}
                          className="absolute top-1/2 h-4 -translate-y-1/2 rounded-[4px] outline-offset-2"
                          style={{ left: `${a}%`, width: `max(${b - a}%, 6px)` }}
                        >
                          <span className="absolute inset-y-[5px] inset-x-0 rounded-full opacity-35" style={{ background: color }} />
                          <span className="absolute top-1/2 left-0 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper" style={{ background: color }} />
                          <span className="absolute top-1/2 right-0 size-2.5 translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper" style={{ background: color }} />
                          {eff !== null && (
                            <span
                              className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-paper"
                              style={{ left: `${((eff - a) / Math.max(b - a, 0.0001)) * 100}%`, borderColor: color }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="min-h-[3.25rem] rounded-box border border-rule-faint bg-paper-3 px-3 py-2 text-small" aria-live="polite">
              {hover ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="flex items-center gap-1.5 font-semibold text-ink">
                    <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: TYPE_COLOR[hover.type] }} />
                    {hover.competitor}
                  </span>
                  <span className="text-ink-2">{hover.magnitude_text}</span>
                  <span className="font-mono text-label text-ink-3">
                    {d.timeline.before} {fullDay.format(new Date(hover.before_acquired_at))}
                  </span>
                  <span className="font-mono text-label text-ink-3">
                    {d.timeline.after} {fullDay.format(new Date(hover.after_acquired_at))}
                  </span>
                  {hover.effective_date && (
                    <span className="font-mono text-label text-ink-3">
                      {d.timeline.effective} {fullDay.format(new Date(`${hover.effective_date}T00:00:00Z`))}
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-ink-3">{d.timeline.tooltip}</span>
              )}
            </div>
          </>
        )}
      </div>
    </Widget>
  );
}

/* Activity feed from the run stream. */

export function FeedPanel({ events, pending, replay, href, className }: { events: RunEvent[]; pending: boolean; replay: boolean; href: string; className?: string }) {
  const rows = events.slice(-40).reverse();
  return (
    <Widget title={d.feed.title} tooltip={d.feed.tooltip} count={events.length || undefined} href={href} replay={replay} className={className}>
      {pending && events.length === 0 ? (
        <WidgetRows rows={8} />
      ) : rows.length === 0 ? (
        <WidgetEmpty text={d.feed.empty} />
      ) : (
        <ol className="max-h-[46rem] flex-1 overflow-y-auto">
          {rows.map((e) => {
            const Icon = SOURCE_ICON[e.source];
            return (
              <li key={e.id} className={cn("grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-start gap-2.5 border-b border-rule-faint px-4 py-2.5", PATCH_ROW)}>
                <span aria-hidden className={cn("mt-0.5 grid size-7 place-items-center rounded-box", SOURCE_TINT[e.source], SOURCE_TEXT[e.source])}>
                  <Icon className="size-3.5" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="line-clamp-2 text-small text-ink">{e.message}</span>
                  <span className="flex items-center gap-2 font-mono text-micro text-ink-3">
                    <time dateTime={e.ts}>{timeFmt.format(new Date(e.ts))}</time>
                    <span>{SOURCE_LABEL[e.source]}</span>
                    <span>{copy.run.stages[e.stage as keyof typeof copy.run.stages] ?? e.stage}</span>
                  </span>
                </span>
                <span
                  className={cn(
                    "num pt-0.5 font-mono text-small font-semibold",
                    e.credits_delta > 0 ? "text-good" : e.credits_delta < 0 ? "text-ink" : "text-ink-3",
                  )}
                >
                  {e.credits_delta === 0 ? "0" : signed(e.credits_delta)}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </Widget>
  );
}

/* Top prospects table. */

const AVATAR = ["bg-keenable-bg text-keenable", "bg-creem-bg text-creem", "bg-builtwith-bg text-builtwith", "bg-llm-bg text-llm"];
const TOP_GRID = "grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(7rem,1fr)_4.5rem_6.5rem]";

export function TopProspectsPanel({ prospects, pending, replay, href, className }: { prospects?: Prospect[]; pending: boolean; replay: boolean; href: string; className?: string }) {
  const top = [...(prospects ?? [])].sort((a, b) => b.intent_score - a.intent_score).slice(0, 8);
  const competitors = [...new Set((prospects ?? []).map((p) => p.competitor_used))];
  const col = d.topProspects.columns;
  return (
    <Widget title={d.topProspects.title} tooltip={d.topProspects.tooltip} count={prospects?.length} href={href} replay={replay} className={className}>
      <WidgetHead className={TOP_GRID}>
        <span>{col.company}</span>
        <span>{col.uses}</span>
        <span>{col.intent}</span>
        <span className="text-right">{col.evidence}</span>
        <span>{col.status}</span>
      </WidgetHead>
      {pending ? (
        <WidgetRows rows={6} />
      ) : top.length === 0 ? (
        <WidgetEmpty text={copy.console.prospects.empty} />
      ) : (
        top.map((p) => (
          <Link key={p.id} href={href} className={cn("grid h-12 items-center gap-3 border-b border-rule-faint px-4 text-small last:border-b-0", PATCH_ROW, TOP_GRID)}>
            <span className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-box font-mono text-micro font-semibold", AVATAR[competitors.indexOf(p.competitor_used) % AVATAR.length])}>
                {initials(p.company)}
              </span>
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate font-medium text-ink">{p.company}</span>
                <span className="truncate font-mono text-micro text-ink-3">{p.domain}</span>
              </span>
            </span>
            <span className="truncate font-mono text-label text-ink-2">{p.competitor_used}</span>
            <span className="flex items-center gap-2">
              <span className="num w-7 font-mono font-semibold text-ink">{p.intent_score}</span>
              <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-viz-track">
                <span className="block h-full rounded-full bg-viz-1" style={{ width: `${p.intent_score}%` }} />
              </span>
            </span>
            <span className="num text-right font-mono text-ink-2">{p.evidence.length}</span>
            <span>
              <StatusBadge status={p.status} />
            </span>
          </Link>
        ))
      )}
    </Widget>
  );
}

/* Latest ledger rows table. */

const KIND_PILL: Record<LedgerEntry["kind"], string> = {
  debit: "border-rule-soft text-ink-2",
  refund: "border-good/30 bg-good-bg text-good",
  topup: "border-accent/30 bg-accent-soft text-accent",
};
const LEDGER_GRID = "grid-cols-[5.5rem_minmax(0,1fr)_5rem_4.5rem]";

export function LedgerPanel({ ledger, prices, pending, className }: { ledger?: LedgerEntry[]; prices?: PriceItem[]; pending: boolean; className?: string }) {
  const rows = (ledger ?? []).slice(0, 8);
  const col = d.ledger.columns;
  return (
    <Widget title={d.ledger.title} tooltip={d.ledger.tooltip} count={ledger?.length} href="/wallet" className={className}>
      <WidgetHead className={LEDGER_GRID}>
        <span>{col.time}</span>
        <span>{col.action}</span>
        <span>{col.kind}</span>
        <span className="text-right">{col.credits}</span>
      </WidgetHead>
      {pending ? (
        <WidgetRows rows={6} />
      ) : rows.length === 0 ? (
        <WidgetEmpty text={d.ledger.empty} />
      ) : (
        rows.map((e, i) => (
          <div key={e.id ?? `${e.ts}-${i}`} className={cn("grid h-10 items-center gap-3 border-b border-rule-faint px-4 text-small last:border-b-0", PATCH_ROW, LEDGER_GRID)}>
            <time dateTime={e.ts} className="font-mono text-micro text-ink-3">
              {timeFmt.format(new Date(e.ts))}
            </time>
            <span className="truncate text-ink-2">{prices?.find((p) => p.action === e.action)?.label ?? e.action}</span>
            <span>
              <span className={cn("inline-flex rounded-chip border px-1.5 py-0.5 text-micro font-medium", KIND_PILL[e.kind])}>{d.ledger.kinds[e.kind]}</span>
            </span>
            <span className={cn("num text-right font-mono font-semibold", e.credits > 0 ? "text-good" : "text-ink")}>{signed(e.credits)}</span>
          </div>
        ))
      )}
    </Widget>
  );
}
