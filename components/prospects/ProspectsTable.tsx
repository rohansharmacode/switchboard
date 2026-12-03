"use client";

import { useMemo, useState } from "react";
import type { Competitor, Prospect } from "@/lib/api/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/states/EmptyState";
import { formatDate } from "@/components/competitors/format";
import { copy } from "@/lib/copy";
import { ProspectDrawer } from "./ProspectDrawer";
import { ScoreBar } from "./ScoreBar";
import { StatusBadge } from "./StatusBadge";

const c = copy.prospects;
const SCORE_STEPS = [0, 40, 60, 80] as const;

function truncate(s: string, n = 110) {
  return s.length > n ? `${s.slice(0, n).trimEnd()}...` : s;
}

type Props = {
  prospects: Prospect[];
  competitors: Competitor[] | undefined;
  campaignId: string;
};

export function ProspectsTable({ prospects, competitors, campaignId }: Props) {
  const [competitor, setCompetitor] = useState("");
  const [minScore, setMinScore] = useState<number>(0);
  const [openId, setOpenId] = useState<string | null>(null);

  const names = useMemo(() => [...new Set(prospects.map((p) => p.competitor_used))].sort(), [prospects]);
  const rows = prospects.filter(
    (p) => (!competitor || p.competitor_used === competitor) && p.intent_score >= minScore,
  );
  const open = prospects.find((p) => p.id === openId) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-8">
        <label className="flex flex-col gap-1.5">
          <span className="label">{c.competitorFilter}</span>
          <select
            value={competitor}
            onChange={(e) => setCompetitor(e.target.value)}
            className="h-11 min-w-56 border border-rule bg-paper px-3 text-body"
          >
            <option value="">{c.filters.all}</option>
            {names.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="label">{c.minScoreFilter}</span>
          <div className="flex">
            {SCORE_STEPS.map((s) => (
              <Button
                key={s}
                variant="secondary"
                aria-pressed={minScore === s}
                onClick={() => setMinScore(s)}
                className={cn("-ml-px", minScore === s ? "bg-ink text-paper" : "border-rule")}
              >
                {s === 0 ? c.anyScore : `${s}+`}
              </Button>
            ))}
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
        <div className="border border-rule">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{c.columns.company}</TableHead>
                <TableHead>{c.competitorColumn}</TableHead>
                <TableHead>{c.scoreColumn}</TableHead>
                <TableHead>{c.columns.evidence}</TableHead>
                <TableHead>{c.columns.status}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => {
                const top = p.evidence[0];
                const dim = p.status === "unqualified";
                const dimCls = dim ? "opacity-50" : undefined;
                return (
                  <TableRow
                    key={p.id}
                    tabIndex={0}
                    role="button"
                    onClick={() => setOpenId(p.id)}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setOpenId(p.id)}
                    className="cursor-pointer hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <TableCell className={dimCls}>
                      <div className="text-body font-semibold">{p.company}</div>
                      <div className="font-mono text-small text-ink-2">{p.domain}</div>
                    </TableCell>
                    <TableCell className={dimCls}>{p.competitor_used}</TableCell>
                    <TableCell className={dimCls}>
                      <ScoreBar score={p.intent_score} />
                    </TableCell>
                    <TableCell className={cn("max-w-[420px] whitespace-normal", dimCls)}>
                      {top ? (
                        <>
                          <div className="text-body">&ldquo;{truncate(top.quote ?? "Technology detected by BuiltWith")}&rdquo;</div>
                          <div className="font-mono text-small text-ink-2">{formatDate(top.acquired_at)}</div>
                        </>
                      ) : (
                        <span className="text-ink-2">{c.noEvidenceCell}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1.5">
                        <span className={dimCls}>
                          <StatusBadge status={p.status} />
                        </span>
                        {dim && <span className="font-mono text-small text-ink-2">{c.refunded(p.credits_refunded)}</span>}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <ProspectDrawer prospect={open} competitors={competitors} campaignId={campaignId} onClose={() => setOpenId(null)} />
    </div>
  );
}
