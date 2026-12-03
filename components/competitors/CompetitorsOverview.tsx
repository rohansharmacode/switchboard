"use client";

import { BarChart, ChartPanel, Donut, Heatmap, KpiRow, KpiTile, MiniRing, nf, type Datum } from "@/components/charts";
import type { Competitor, TriggerType } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { formatDate, formatMonth } from "./format";
import { TRIGGER_ORDER } from "./meta";
import type { TimelineItem } from "./TriggerTimeline";

const t = copy.charts.competitors;

/** Same hues as TRIGGER_META, as CSS variables for SVG fills. */
const TYPE_COLOR: Record<TriggerType, string> = {
  price_increase: "var(--src-creem)",
  limit_cut: "var(--src-builtwith)",
  feature_removed: "var(--bad)",
  terms_change: "var(--accent)",
};

const MAX_MONTHS = 12;
const shortMonth = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

function monthKey(d: Date) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** KPI row and charts above the timeline. Every number counts returned rows. */
export function CompetitorsOverview({ competitors, items }: { competitors: Competitor[]; items: TimelineItem[] }) {
  const withHistory = competitors.filter((c) => c.history_available).length;
  const price = items.filter((i) => i.trigger.type === "price_increase").length;
  const latest = items[items.length - 1];

  const perCompetitor: Datum[] = competitors
    .map((c) => ({ key: c.domain, label: c.name, value: c.history_available ? c.triggers.length : 0 }))
    .sort((a, b) => b.value - a.value);

  const byType: Datum[] = TRIGGER_ORDER.map((type) => ({
    key: type,
    label: copy.competitors.triggerTypes[type],
    value: items.filter((i) => i.trigger.type === type).length,
    color: TYPE_COLOR[type],
  }));

  // Months from the first to the last trigger, capped to the most recent twelve.
  const months: { key: string; label: string; title: string }[] = [];
  if (items.length > 0) {
    const first = items[0].date;
    const last = latest.date;
    const cur = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1));
    while (cur <= last) {
      months.push({ key: monthKey(cur), label: shortMonth.format(cur), title: formatMonth(cur) });
      cur.setUTCMonth(cur.getUTCMonth() + 1);
    }
  }
  const cols = months.slice(-MAX_MONTHS);
  const rows = competitors.filter((c) => c.history_available).map((c) => ({ key: c.domain, label: c.name }));
  const values = rows.map((r) =>
    cols.map((m) => items.filter((i) => i.competitor.domain === r.key && monthKey(i.date) === m.key).length),
  );

  return (
    <div className="flex flex-col gap-3">
      <KpiRow label={copy.competitors.page.title}>
        <KpiTile label={t.kpiCompetitors} value={nf.format(competitors.length)} sub={t.kpiCompetitorsSub(withHistory)} />
        <KpiTile label={t.kpiTriggers} value={nf.format(items.length)} sub={t.kpiTriggersSub} />
        <KpiTile
          label={t.kpiPrice}
          value={nf.format(price)}
          sub={t.kpiPriceSub}
          visual={items.length > 0 ? <MiniRing value={price / items.length} color={TYPE_COLOR.price_increase} /> : undefined}
        />
        <KpiTile
          label={t.kpiLatest}
          value={
            latest ? (
              <time dateTime={latest.date.toISOString()} className="font-serif text-title font-medium tracking-normal">
                {formatDate(latest.date)}
              </time>
            ) : (
              <span className="text-title">{t.kpiLatestNone}</span>
            )
          }
          sub={latest ? `${latest.competitor.name}, ${copy.competitors.triggerTypes[latest.trigger.type]}` : undefined}
        />
      </KpiRow>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_1fr_1.3fr]">
        <ChartPanel title={t.perCompetitorTitle}>
          <BarChart title={t.perCompetitorTitle} data={perCompetitor} color="var(--src-creem)" />
        </ChartPanel>
        <ChartPanel title={t.byTypeTitle}>
          <Donut title={t.byTypeTitle} data={byType} centerLabel={copy.competitors.triggers} />
        </ChartPanel>
        {cols.length > 0 && rows.length > 0 && (
          <ChartPanel title={t.byMonthTitle} hint={t.byMonthHint}>
            <Heatmap title={t.byMonthTitle} rows={rows} cols={cols} values={values} color="var(--src-creem)" />
          </ChartPanel>
        )}
      </div>
    </div>
  );
}
