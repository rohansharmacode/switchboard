// Pure derivations for the console charts. Every value here is a count, sum or
// grouping of rows the API returned. Nothing is projected or invented.
import type { Competitor, Draft, LedgerEntry, PriceItem, Prospect, RunEvent, Source, Stage, Trigger } from "@/lib/api/types";

export type Point = { i: number; y: number; ts: string; label: string; delta: number };

/**
 * Running balance after each ledger row, oldest first. The API returns the current
 * balance and the rows; walking back from the balance gives each earlier value.
 * The first point is the balance before the oldest row.
 */
export function runningBalance(ledger: LedgerEntry[], balance: number): Point[] {
  if (ledger.length === 0) return [];
  // The API lists newest first. Reverse keeps same-second rows in their true order.
  const rows = [...ledger].reverse();
  const after: number[] = new Array(rows.length);
  after[rows.length - 1] = balance;
  for (let i = rows.length - 2; i >= 0; i--) after[i] = after[i + 1] - rows[i + 1].credits;
  const start = after[0] - rows[0].credits;
  return [
    { i: 0, y: start, ts: rows[0].ts, label: "", delta: 0 },
    ...rows.map((r, k) => ({ i: k + 1, y: after[k], ts: r.ts, label: r.action, delta: r.credits })),
  ];
}

/** Credits spent so far after each run event that moved credits. */
export function cumulativeSpend(events: RunEvent[]): Point[] {
  const out: Point[] = [];
  for (const e of events) {
    if (e.credits_delta === 0) continue;
    out.push({ i: out.length, y: e.counters.credits_spent, ts: e.ts, label: e.message, delta: e.credits_delta });
  }
  return out;
}

export type Slice = { key: string; label: string; value: number };

function labelFor(action: string, prices: PriceItem[] | undefined): string {
  return prices?.find((p) => p.action === action)?.label ?? action;
}

/** Ledger debits grouped by price list action, largest first. */
export function spendByAction(ledger: LedgerEntry[], prices?: PriceItem[]): Slice[] {
  const m = new Map<string, number>();
  for (const e of ledger) if (e.kind === "debit") m.set(e.action, (m.get(e.action) ?? 0) - e.credits);
  return [...m.entries()]
    .map(([key, value]) => ({ key, label: labelFor(key, prices), value }))
    .sort((a, b) => b.value - a.value);
}

/** Run events that spent credits, grouped by step, largest first. */
export function spendByStep(events: RunEvent[], prices?: PriceItem[]): Slice[] {
  const m = new Map<string, number>();
  for (const e of events) if (e.credits_delta < 0) m.set(e.step, (m.get(e.step) ?? 0) - e.credits_delta);
  return [...m.entries()]
    .map(([key, value]) => ({ key, label: labelFor(key, prices), value }))
    .sort((a, b) => b.value - a.value);
}

/** Folds slices past `max` into one "other" slice, so the palette never cycles. */
export function foldSlices(slices: Slice[], max: number, otherLabel: string): Slice[] {
  if (slices.length <= max) return slices;
  const head = slices.slice(0, max - 1);
  const rest = slices.slice(max - 1).reduce((n, s) => n + s.value, 0);
  return [...head, { key: "__other", label: otherLabel, value: rest }];
}

export const INTENT_BANDS = [
  [0, 19],
  [20, 39],
  [40, 59],
  [60, 79],
  [80, 100],
] as const;

/** Prospects per intent score band. */
export function intentBands(prospects: Prospect[]): { label: string; value: number; qualified: number }[] {
  return INTENT_BANDS.map(([lo, hi]) => {
    const inBand = prospects.filter((p) => p.intent_score >= lo && p.intent_score <= hi);
    return {
      label: `${lo}-${hi}`,
      value: inBand.length,
      qualified: inBand.filter((p) => isQualified(p)).length,
    };
  });
}

export function isQualified(p: Prospect): boolean {
  return p.status === "qualified" || p.status === "offered" || p.status === "won";
}

export const DRAFT_ORDER: Draft["status"][] = ["pending", "approved", "queued", "rejected"];

export function draftCounts(drafts: Draft[]): Record<Draft["status"], number> {
  const out = { pending: 0, approved: 0, queued: 0, rejected: 0 };
  for (const d of drafts) out[d.status] += 1;
  return out;
}

export const SOURCE_ORDER: Source[] = ["keenable", "builtwith", "creem", "llm", "system"];
export const MATRIX_STAGES: Stage[] = ["competitors", "triggers", "prospects", "evidence", "outreach"];

/** Run events per source and stage. Rows follow SOURCE_ORDER, columns MATRIX_STAGES. */
export function sourceStageMatrix(events: RunEvent[]): { rows: number[][]; totals: Record<Source, number>; max: number } {
  const rows = SOURCE_ORDER.map(() => MATRIX_STAGES.map(() => 0));
  const totals = { keenable: 0, builtwith: 0, creem: 0, llm: 0, system: 0 };
  let max = 0;
  for (const e of events) {
    const r = SOURCE_ORDER.indexOf(e.source);
    const c = MATRIX_STAGES.indexOf(e.stage);
    totals[e.source] += 1;
    if (r < 0 || c < 0) continue;
    rows[r][c] += 1;
    max = Math.max(max, rows[r][c]);
  }
  return { rows, totals, max };
}

export type TimelineTrigger = Trigger & { competitor: string };

/** Competitors with their triggers, plus the date range that holds every capture. */
export function triggerTimeline(competitors: Competitor[]): {
  rows: { name: string; domain: string; triggers: TimelineTrigger[] }[];
  min: number;
  max: number;
} | null {
  const rows = competitors
    .filter((c) => c.triggers.length > 0)
    .map((c) => ({ name: c.name, domain: c.domain, triggers: c.triggers.map((t) => ({ ...t, competitor: c.name })) }));
  const times: number[] = [];
  for (const r of rows)
    for (const t of r.triggers) {
      times.push(Date.parse(t.before_acquired_at), Date.parse(t.after_acquired_at));
      if (t.effective_date) times.push(Date.parse(`${t.effective_date}T00:00:00Z`));
    }
  if (times.length === 0) return null;
  return { rows, min: Math.min(...times), max: Math.max(...times) };
}

export function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}
