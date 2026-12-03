// Pure helpers over the ledger rows the wallet returned. Only counting and summing.
import type { LedgerEntry } from "@/lib/api/types";

export type Kind = LedgerEntry["kind"];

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
