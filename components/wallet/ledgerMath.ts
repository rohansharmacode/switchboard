// Pure helpers over the ledger rows the wallet returned. Only counting and summing.
import type { LedgerEntry } from "@/lib/api/types";

export type Kind = LedgerEntry["kind"];

export interface LedgerTotals {
  debits: number;
  refunds: number;
  topups: number;
  counts: Record<Kind, number>;
  campaigns: number;
}

export function ledgerTotals(ledger: LedgerEntry[]): LedgerTotals {
  const t: LedgerTotals = { debits: 0, refunds: 0, topups: 0, counts: { debit: 0, refund: 0, topup: 0 }, campaigns: 0 };
  const campaigns = new Set<string>();
  for (const e of ledger) {
    t.counts[e.kind] += 1;
    if (e.kind === "debit") t.debits += Math.abs(e.credits);
    else if (e.kind === "refund") t.refunds += Math.abs(e.credits);
    else t.topups += Math.abs(e.credits);
    if (e.campaign_id) campaigns.add(e.campaign_id);
  }
  t.campaigns = campaigns.size;
  return t;
}

export interface BalanceRow {
  entry: LedgerEntry;
  /** Balance right after this row, walked back from the live balance. */
  after: number;
  t: number;
}

/** Oldest first. The last row ends at the live balance; earlier rows subtract later movements. */
export function runningBalance(ledger: LedgerEntry[], balance: number): { start: number; rows: BalanceRow[] } {
  const sorted = ledger
    .map((entry, i) => ({ entry, i, t: Date.parse(entry.ts) }))
    .sort((a, b) => a.t - b.t || b.i - a.i);
  let after = balance;
  const rows: BalanceRow[] = new Array(sorted.length);
  for (let k = sorted.length - 1; k >= 0; k--) {
    rows[k] = { entry: sorted[k].entry, after, t: sorted[k].t };
    after -= sorted[k].entry.credits;
  }
  return { start: after, rows };
}

export interface StepSpend {
  action: string;
  credits: number;
  rows: number;
}

/** Debited credits grouped by action, in price list order when known. */
export function spendByStep(ledger: LedgerEntry[], order: string[]): StepSpend[] {
  const m = new Map<string, StepSpend>();
  for (const e of ledger) {
    if (e.kind !== "debit") continue;
    const s = m.get(e.action) ?? { action: e.action, credits: 0, rows: 0 };
    s.credits += Math.abs(e.credits);
    s.rows += 1;
    m.set(e.action, s);
  }
  const rank = (a: string) => {
    const i = order.indexOf(a);
    return i === -1 ? order.length : i;
  };
  return [...m.values()].sort((a, b) => rank(a.action) - rank(b.action) || a.action.localeCompare(b.action));
}

// Categorical slots. Theme tokens --chart-N win when present; source tokens are the fallback.
const SLOTS = [
  "var(--chart-1, var(--src-keenable))",
  "var(--chart-2, var(--src-builtwith))",
  "var(--chart-3, var(--src-creem))",
  "var(--chart-4, var(--src-llm))",
  "var(--chart-5, var(--warn))",
  "var(--chart-6, var(--src-system))",
];
export const OTHER_COLOR = "var(--chart-other, var(--ink-3))";

/** Colour follows the action's place in the price list, never its rank by spend. */
export function stepColor(action: string, order: string[]): string {
  const i = order.indexOf(action);
  return i >= 0 && i < SLOTS.length ? SLOTS[i] : OTHER_COLOR;
}
