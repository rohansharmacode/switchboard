"use client";

import { BarChart, ChartPanel, Donut, KpiRow, KpiTile, MiniRing, nf, type Datum } from "@/components/charts";
import type { Prospect, ProspectStatus } from "@/lib/api/types";
import { copy } from "@/lib/copy";

const t = copy.charts.prospects;

const STATUS_ORDER: ProspectStatus[] = ["new", "qualified", "offered", "won", "unqualified"];
const STATUS_COLOR: Record<ProspectStatus, string> = {
  new: "var(--src-system)",
  qualified: "var(--src-keenable)",
  offered: "var(--src-creem)",
  won: "var(--good)",
  unqualified: "var(--rule)",
};
const QUALIFIED: ProspectStatus[] = ["qualified", "offered", "won"];

/** KPI row and charts above the prospects table. Every number counts or sums returned rows. */
export function ProspectsOverview({ prospects }: { prospects: Prospect[] }) {
  const found = prospects.length;
  const qualified = prospects.filter((p) => QUALIFIED.includes(p.status)).length;
  const avgIntent = found ? Math.round(prospects.reduce((s, p) => s + p.intent_score, 0) / found) : 0;
  const evidence = prospects.reduce((s, p) => s + p.evidence.length, 0);
  const refunded = prospects.reduce((s, p) => s + p.credits_refunded, 0);

  const bins: Datum[] = Array.from({ length: 10 }, (_, i) => {
    const lo = i * 10;
    const hi = i === 9 ? 100 : lo + 9;
    return {
      key: String(lo),
      label: String(lo),
      value: prospects.filter((p) => p.intent_score >= lo && p.intent_score <= hi).length,
    };
  }).map((b, i) => ({ ...b, label: i === 9 ? "90+" : b.label }));

  const byCompetitor = new Map<string, number>();
  for (const p of prospects) byCompetitor.set(p.competitor_used, (byCompetitor.get(p.competitor_used) ?? 0) + 1);
  const competitorData: Datum[] = [...byCompetitor.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => ({ key: name, label: name, value: n }));

  const statusData: Datum[] = STATUS_ORDER.map((s) => ({
    key: s,
    label: copy.prospects.statuses[s],
    value: prospects.filter((p) => p.status === s).length,
    color: STATUS_COLOR[s],
  }));

  return (
    <div className="flex flex-col gap-3">
      <KpiRow label={copy.prospects.title}>
        <KpiTile label={t.kpiFound} value={nf.format(found)} sub={t.kpiFoundSub} />
        <KpiTile
          label={t.kpiQualified}
          value={nf.format(qualified)}
          sub={t.kpiQualifiedSub}
          visual={found > 0 ? <MiniRing value={qualified / found} color="var(--src-keenable)" /> : undefined}
        />
        <KpiTile
          label={t.kpiIntent}
          value={found ? nf.format(avgIntent) : "0"}
          unit="/ 100"
          sub={t.kpiIntentSub}
          visual={found > 0 ? <MiniRing value={avgIntent / 100} color="var(--src-creem)" /> : undefined}
        />
        <KpiTile label={t.kpiEvidence} value={nf.format(evidence)} sub={t.kpiEvidenceSub(found)} />
        <KpiTile label={t.kpiRefunded} value={nf.format(refunded)} sub={t.kpiRefundedSub} />
      </KpiRow>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.2fr_1fr_1fr]">
        <ChartPanel title={t.histogramTitle} hint={t.histogramHint}>
          <BarChart
            title={t.histogramTitle}
            data={bins}
            orientation="vertical"
            color="var(--src-creem)"
            height={150}
            xLabel={t.histogramX}
            format={(n) => nf.format(n)}
          />
        </ChartPanel>
        <ChartPanel title={t.byCompetitorTitle}>
          <BarChart title={t.byCompetitorTitle} data={competitorData} color="var(--src-keenable)" />
        </ChartPanel>
        <ChartPanel title={t.byStatusTitle}>
          <Donut title={t.byStatusTitle} data={statusData} centerLabel={copy.charts.total} />
        </ChartPanel>
      </div>
    </div>
  );
}
