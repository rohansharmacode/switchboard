"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronsUpDown, Copy, PanelRightOpen } from "lucide-react";
import type { Competitor, Prospect } from "@/lib/api/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/states/EmptyState";
import { formatDate } from "@/components/competitors/format";
import { Kbd } from "@/components/competitors/meta";
import { CompanyLogo } from "@/components/competitors/CompanyLogo";
import { copy } from "@/lib/copy";
import { ProspectDrawer } from "./ProspectDrawer";
import { ScoreBar } from "./ScoreBar";
import { StatusBadge } from "./StatusBadge";

const c = copy.prospects;
const SCORE_STEPS = [0, 40, 60, 80] as const;
const STATUS_RANK = { won: 0, offered: 1, qualified: 2, new: 3, unqualified: 4 } as const;

type SortKey = "company" | "competitor" | "intent" | "evidence" | "status";
type Sort = { key: SortKey; dir: 1 | -1 };

function newestEvidence(p: Prospect) {
  return p.evidence.reduce((m, e) => Math.max(m, Date.parse(e.acquired_at)), 0);
}

function compare(a: Prospect, b: Prospect, key: SortKey): number {
  switch (key) {
    case "company":
      return a.company.localeCompare(b.company);
    case "competitor":
      return a.competitor_used.localeCompare(b.competitor_used);
    case "intent":
      return a.intent_score - b.intent_score;
    case "evidence":
      return newestEvidence(a) - newestEvidence(b);
    case "status":
      return STATUS_RANK[a.status] - STATUS_RANK[b.status];
  }
}

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

function SortHead({
  label,
  k,
  sort,
  onSort,
  className,
}: {
  label: string;
  k: SortKey;
  sort: Sort;
  onSort: (k: SortKey) => void;
  className?: string;
}) {
  const on = sort.key === k;
  const Icon = !on ? ChevronsUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
      className={cn("sticky top-0 z-10 border-b border-rule-soft bg-paper-3 px-4 py-0 text-left", className)}
    >
      <button
        type="button"
        onClick={() => onSort(k)}
        aria-label={c.table.sortBy(label)}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 text-label font-medium whitespace-nowrap",
          on ? "text-ink" : "text-ink-2 hover:text-ink",
        )}
      >
        {label}
        <Icon aria-hidden className={cn("size-3.5", on ? "text-accent" : "text-ink-3")} />
      </button>
    </th>
  );
}

type Props = {
  prospects: Prospect[];
  competitors: Competitor[] | undefined;
  campaignId: string;
};

export function ProspectsTable({ prospects, competitors, campaignId }: Props) {
  const [competitor, setCompetitor] = useState("");
  const [minScore, setMinScore] = useState<number>(0);
  const [sort, setSort] = useState<Sort>({ key: "intent", dir: -1 });
  const [openId, setOpenId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLTableRowElement>());

  const names = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of prospects) counts.set(p.competitor_used, (counts.get(p.competitor_used) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [prospects]);
  const byCompetitor = prospects.filter((p) => !competitor || p.competitor_used === competitor);
  const rows = byCompetitor
    .filter((p) => p.intent_score >= minScore)
    .sort((a, b) => compare(a, b, sort.key) * sort.dir || a.company.localeCompare(b.company));
  const open = prospects.find((p) => p.id === openId) ?? null;

  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (openId || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== "j" && e.key !== "k") return;
      const list = rowsRef.current;
      if (list.length === 0) return;
      e.preventDefault();
      const idx = list.findIndex((p) => p.id === activeId);
      const nextIdx = idx < 0 ? 0 : Math.min(list.length - 1, Math.max(0, idx + (e.key === "j" ? 1 : -1)));
      const next = list[nextIdx];
      setActiveId(next.id);
      const el = rowRefs.current.get(next.id);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "nearest" });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId, activeId]);

  function onSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "intent" || key === "evidence" ? -1 : 1 }));
  }

  function copyDomain(domain: string) {
    void navigator.clipboard?.writeText(domain).then(() => {
      setCopied(domain);
      window.setTimeout(() => setCopied((d) => (d === domain ? null : d)), 1500);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-card border border-rule-soft bg-paper px-3 py-2">
        <div role="group" aria-label={c.competitorFilter} className="flex flex-wrap gap-2">
          {[["", prospects.length] as const, ...names].map(([name, n]) => {
            const on = competitor === name;
            return (
              <button
                key={name || "all"}
                type="button"
                aria-pressed={on}
                onClick={() => setCompetitor(name)}
                className={cn(
                  "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-small font-medium transition-colors",
                  on ? "border-ink bg-ink text-paper" : "border-rule-soft bg-paper text-ink-2 hover:border-rule hover:text-ink",
                )}
              >
                {name || c.table.allCompetitors}
                <span className={cn("num font-mono text-label", on ? "text-paper/70" : "text-ink-3")}>{n}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="label">{c.minScoreFilter}</span>
          <div role="group" aria-label={c.minScoreFilter} className="flex rounded-box border border-rule-soft bg-paper-2 p-0.5">
            {SCORE_STEPS.map((s) => {
              const on = minScore === s;
              const n = byCompetitor.filter((p) => p.intent_score >= s).length;
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setMinScore(s)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-small font-medium transition-colors",
                    on ? "bg-paper text-ink ring-1 ring-rule-soft" : "text-ink-2 hover:text-ink",
                  )}
                >
                  {s === 0 ? c.anyScore : `${s}+`}
                  <span className="num font-mono text-label text-ink-3">{n}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={c.noMatch.title}
          body={c.noMatch.body}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setCompetitor("");
                setMinScore(0);
              }}
            >
              {c.noMatch.action}
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-card border border-rule-soft bg-paper">
          <div className="max-h-[calc(100vh-200px)] min-h-[360px] overflow-auto">
            <table className="w-full border-separate border-spacing-0 text-small">
              <thead>
                <tr>
                  <SortHead label={c.columns.company} k="company" sort={sort} onSort={onSort} className="pl-5" />
                  <SortHead label={c.competitorColumn} k="competitor" sort={sort} onSort={onSort} />
                  <SortHead label={c.scoreColumn} k="intent" sort={sort} onSort={onSort} />
                  <SortHead label={c.table.topEvidence} k="evidence" sort={sort} onSort={onSort} />
                  <SortHead label={c.columns.status} k="status" sort={sort} onSort={onSort} />
                  <th className="sticky top-0 z-10 w-20 border-b border-rule-soft bg-paper-3" aria-hidden />
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const top = p.evidence[0];
                  const dim = p.status === "unqualified";
                  const active = p.id === activeId;
                  const cell = "border-b border-rule-soft px-3 py-1.5 align-middle";
                  return (
                    <tr
                      key={p.id}
                      ref={(el) => {
                        if (el) rowRefs.current.set(p.id, el);
                        else rowRefs.current.delete(p.id);
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={c.table.openRow(p.company)}
                      onClick={() => setOpenId(p.id)}
                      onFocus={() => setActiveId(p.id)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setOpenId(p.id);
                        }
                      }}
                      className={cn(
                        "group cursor-pointer transition-colors outline-none",
                        active ? "bg-accent-soft/70" : "hover:bg-paper-3",
                      )}
                    >
                      <td className={cn(cell, "relative pl-5")}>
                        <span
                          aria-hidden
                          className={cn("absolute inset-y-0 left-0 w-0.5 transition-colors", active ? "bg-accent" : "bg-transparent")}
                        />
                        <div className={cn("flex max-w-[240px] items-center gap-3", dim && "opacity-55")}>
                          <CompanyLogo domain={p.domain} name={p.company} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate text-small font-semibold">{p.company}</div>
                            <div className="truncate font-mono text-label text-ink-3">{p.domain}</div>
                          </div>
                        </div>
                      </td>
                      <td className={cn(cell, "text-small whitespace-nowrap text-ink-2", dim && "opacity-55")}>{p.competitor_used}</td>
                      <td className={cn(cell, dim && "opacity-55")}>
                        <ScoreBar score={p.intent_score} />
                      </td>
                      <td className={cn(cell, "max-w-[300px]", dim && "opacity-55")}>
                        {top ? (
                          <>
                            <div className="truncate text-small">&ldquo;{top.quote ?? "Technology detected by BuiltWith"}&rdquo;</div>
                            <div className="mt-0.5 flex items-center gap-2 font-mono text-label text-ink-3">
                              <span>{c.drawer.evidenceKinds[top.kind]}</span>
                              <span aria-hidden className="size-0.5 rounded-full bg-ink-3" />
                              <time dateTime={top.acquired_at}>{formatDate(top.acquired_at)}</time>
                            </div>
                          </>
                        ) : (
                          <span className="text-small text-ink-3">{c.noEvidenceCell}</span>
                        )}
                      </td>
                      <td className={cell}>
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={p.status} />
                          {dim && <span className="font-mono text-label text-good">{c.refunded(p.credits_refunded)}</span>}
                        </div>
                      </td>
                      <td className={cn(cell, "pr-4")}>
                        <div
                          className={cn(
                            "flex justify-end gap-1 transition-opacity",
                            active ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                          )}
                        >
                          <button
                            type="button"
                            tabIndex={-1}
                            aria-label={c.table.copyDomain(p.domain)}
                            title={copied === p.domain ? c.table.copied : c.table.copyDomain(p.domain)}
                            onClick={(e) => {
                              e.stopPropagation();
                              copyDomain(p.domain);
                            }}
                            className="grid size-8 place-items-center rounded-box border border-rule-soft bg-paper text-ink-2 hover:text-ink"
                          >
                            {copied === p.domain ? <Check className="size-4 text-good" /> : <Copy className="size-4" />}
                          </button>
                          <button
                            type="button"
                            tabIndex={-1}
                            aria-label={c.table.openRow(p.company)}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenId(p.id);
                            }}
                            className="grid size-8 place-items-center rounded-box border border-rule-soft bg-paper text-ink-2 hover:text-ink"
                          >
                            <PanelRightOpen className="size-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule-soft bg-paper-3 px-5 py-2.5 text-label text-ink-3">
            <span className="num font-mono">{c.table.showing(rows.length, prospects.length)}</span>
            <span className="flex items-center gap-1.5">
              <Kbd>J</Kbd>
              <Kbd>K</Kbd>
              <span className="mr-3">{c.table.move}</span>
              <Kbd>&crarr;</Kbd>
              <span>{c.table.open}</span>
            </span>
          </div>
        </div>
      )}

      <ProspectDrawer prospect={open} competitors={competitors} campaignId={campaignId} onClose={() => setOpenId(null)} />
    </div>
  );
}
