import { describe, expect, it } from "vitest";
import type { LedgerEntry } from "@/lib/api/types";
import { foldSlices, intentBands, runningBalance, spendByAction } from "../derive";

const row = (action: string, credits: number, kind: LedgerEntry["kind"], ts: string): LedgerEntry => ({ action, credits, kind, ts });

describe("console derivations", () => {
  // The API lists the ledger newest first.
  const ledger: LedgerEntry[] = [
    row("topup_pack_500", 500, "topup", "2026-12-03T12:03:00Z"),
    row("qualify_prospect", 5, "refund", "2026-12-03T12:02:00Z"),
    row("qualify_prospect", -5, "debit", "2026-12-03T12:01:00Z"),
    row("keenable_search", -1, "debit", "2026-12-03T12:00:00Z"),
  ];

  it("works the running balance back from the returned balance", () => {
    const pts = runningBalance(ledger, 619);
    expect(pts.map((p) => p.y)).toEqual([120, 119, 114, 119, 619]);
    expect(pts[pts.length - 1].y).toBe(619);
  });

  it("sums only debits by action", () => {
    expect(spendByAction(ledger)).toEqual([
      { key: "qualify_prospect", label: "qualify_prospect", value: 5 },
      { key: "keenable_search", label: "keenable_search", value: 1 },
    ]);
  });

  it("folds extra slices into one other slice", () => {
    const s = [1, 2, 3, 4].map((v) => ({ key: `k${v}`, label: `k${v}`, value: v }));
    const out = foldSlices(s, 3, "Other");
    expect(out).toHaveLength(3);
    expect(out[2]).toEqual({ key: "__other", label: "Other", value: 7 });
  });

  it("counts prospects per intent band", () => {
    const p = (intent_score: number) => ({ intent_score, status: "new" }) as never;
    expect(intentBands([p(5), p(19), p(20), p(100)]).map((b) => b.value)).toEqual([2, 1, 0, 0, 1]);
  });
});
