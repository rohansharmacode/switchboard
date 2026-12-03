"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowDownRight, Plus, Search, Undo2, type LucideIcon } from "lucide-react";
import type { LedgerEntry } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";
import type { BalanceRow, Kind } from "./ledgerMath";

const w = copy.wallet;
const d = copy.wallet.dash;
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero" });
const nf = new Intl.NumberFormat("en-US");
const time = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export const KIND_STYLE: Record<Kind, { icon: LucideIcon; pill: string; amount: string }> = {
  debit: { icon: ArrowDownRight, pill: "border-rule bg-paper-2 text-ink-2", amount: "text-ink" },
  refund: { icon: Undo2, pill: "border-accent/40 bg-accent-soft text-accent", amount: "text-accent" },
  topup: { icon: Plus, pill: "border-accent bg-paper text-accent", amount: "text-accent" },
};

export function KindPill({ kind }: { kind: Kind }) {
  const s = KIND_STYLE[kind];
  const Icon = s.icon;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-[var(--radius,8px)] border px-2 py-0.5 text-label font-medium whitespace-nowrap", s.pill)}>
      <Icon aria-hidden className="size-3.5" />
      {w.ledgerKinds[kind]}
    </span>
  );
}

const KINDS: (Kind | "all")[] = ["all", "debit", "refund", "topup"];
const ACCOUNT = "__account";

export function LedgerTable({ rows, labels }: { rows: BalanceRow[]; labels: Map<string, string> }) {
  const [kind, setKind] = useState<Kind | "all">("all");
  const [campaign, setCampaign] = useState<string>("all");
  const [q, setQ] = useState("");

  // Newest first for reading.
  const newest = useMemo(() => [...rows].reverse(), [rows]);
  const campaigns = useMemo(
    () => [...new Set(rows.map((r) => r.entry.campaign_id).filter((c): c is string => !!c))],
    [rows],
  );
  const counts = useMemo(() => {
    const c = { all: rows.length, debit: 0, refund: 0, topup: 0 };
    rows.forEach((r) => (c[r.entry.kind] += 1));
    return c;
  }, [rows]);

  const needle = q.trim().toLowerCase();
  const filtered = newest.filter(({ entry: e }) => {
    if (kind !== "all" && e.kind !== kind) return false;
    if (campaign === ACCOUNT && e.campaign_id) return false;
    if (campaign !== "all" && campaign !== ACCOUNT && e.campaign_id !== campaign) return false;
    if (needle && !`${e.action} ${labels.get(e.action) ?? ""}`.toLowerCase().includes(needle)) return false;
    return true;
  });

  return (
    <div className="flex flex-col">
      <div role="group" aria-label={d.filters.label} className="flex flex-wrap items-center gap-3 border-b border-rule-soft px-5 py-3">
        <div className="flex overflow-hidden rounded-[var(--radius,8px)] border border-rule-soft">
          {KINDS.map((k) => {
            const on = k === kind;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => setKind(k)}
                className={cn(
                  "flex h-9 items-center gap-2 border-r border-rule-soft px-3 text-small last:border-r-0",
                  on ? "bg-accent-soft font-medium text-accent" : "bg-paper text-ink-2 hover:bg-paper-2",
                )}
              >
                {k === "all" ? d.filters.all : w.ledgerKinds[k]}
                <span className="num font-mono text-micro text-ink-3">{counts[k]}</span>
              </button>
            );
          })}
        </div>
        <label className="flex h-9 items-center gap-2 rounded-[var(--radius,8px)] border border-rule-soft bg-paper pl-3 text-small text-ink-2">
          <span className="text-ink-3">{d.filters.campaign}</span>
          <select
            value={campaign}
            onChange={(e) => setCampaign(e.target.value)}
            className="h-full max-w-[14rem] truncate bg-transparent pr-2 font-mono text-small text-ink outline-none"
          >
            <option value="all">{d.filters.allCampaigns}</option>
            <option value={ACCOUNT}>{d.filters.accountOnly}</option>
            {campaigns.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="flex h-9 min-w-[12rem] flex-1 items-center gap-2 rounded-[var(--radius,8px)] border border-rule-soft bg-paper px-3 text-small sm:max-w-[18rem]">
          <Search aria-hidden className="size-4 text-ink-3" />
          <span className="sr-only">{d.filters.search}</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={d.filters.search}
            className="h-full min-w-0 flex-1 bg-transparent text-small text-ink outline-none placeholder:text-ink-3"
          />
        </label>
        <span className="num ml-auto font-mono text-label text-ink-3">{d.filters.shown(filtered.length, rows.length)}</span>
      </div>

      <div className="max-h-[38rem] overflow-auto">
        <table className="w-full min-w-[880px] border-collapse text-small">
          <thead className="sticky top-0 z-[1] bg-paper-3">
            <tr className="border-b border-rule-soft">
              <th scope="col" className="mono-label px-5 py-2 text-left">{d.columns.time}</th>
              <th scope="col" className="mono-label px-3 py-2 text-left">{d.columns.kind}</th>
              <th scope="col" className="mono-label px-3 py-2 text-left">{d.columns.action}</th>
              <th scope="col" className="mono-label px-3 py-2 text-left">{d.columns.campaign}</th>
              <th scope="col" className="mono-label px-3 py-2 text-left">{d.columns.prospect}</th>
              <th scope="col" className="mono-label px-3 py-2 text-right">{d.columns.credits}</th>
              <th scope="col" className="mono-label px-5 py-2 text-right whitespace-nowrap">{d.columns.balance}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-body text-ink-2">
                  {d.noMatch}
                </td>
              </tr>
            ) : (
              filtered.map(({ entry, after }, i) => <Row key={entry.id ?? `${entry.ts}-${i}`} entry={entry} after={after} labels={labels} index={i} />)
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

function Row({ entry, after, labels, index }: { entry: LedgerEntry; after: number; labels: Map<string, string>; index: number }) {
  const refund = entry.kind === "refund";
  const s = KIND_STYLE[entry.kind];
  return (
    <motion.tr
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: EASE_OUT, delay: Math.min(index, 10) * 0.03 }}
      className={cn("border-b border-rule-faint last:border-b-0", refund ? "bg-accent-soft" : "hover:bg-paper-2")}>
      <td className="num px-5 py-1.5 font-mono text-label whitespace-nowrap text-ink-3">
        <time dateTime={entry.ts}>{time.format(new Date(entry.ts))}</time>
      </td>
      <td className="px-3 py-1.5">
        <KindPill kind={entry.kind} />
      </td>
      <td className="px-3 py-1.5">
        <span className="text-small text-ink">{labels.get(entry.action) ?? entry.action}</span>
        <span className="ml-2 font-mono text-micro text-ink-3">{entry.action}</span>
        {refund && <span className="block text-label text-accent">{w.refundNote}</span>}
      </td>
      <td className="px-3 py-1.5">
        {entry.campaign_id ? (
          <Link
            href={`/c/${entry.campaign_id}`}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius,8px)] border border-rule-soft bg-paper px-1.5 py-0.5 font-mono text-micro text-ink-2 hover:border-accent hover:text-accent"
          >
            <span aria-hidden className="grid size-4 place-items-center rounded-[var(--radius,8px)] bg-accent-soft text-[10px] font-semibold text-accent">
              {entry.campaign_id.replace(/^[^a-z0-9]*[a-z]+_/i, "").slice(0, 2).toUpperCase()}
            </span>
            {entry.campaign_id}
          </Link>
        ) : (
          <span className="font-mono text-micro text-ink-3">{copy.wallet.dash.accountChip}</span>
        )}
      </td>
      <td className="px-3 py-1.5 font-mono text-micro text-ink-3">{entry.prospect_id ?? "-"}</td>
      <td className={cn("num px-3 py-1.5 text-right font-mono text-small font-semibold", s.amount)}>{signed.format(entry.credits)}</td>
      <td className="num px-5 py-1.5 text-right font-mono text-small text-ink-2">{nf.format(after)}</td>
    </motion.tr>
  );
}
