"use client";

import type { Draft } from "@/lib/api/types";
import { BarChart, ChartPanel, Donut, KpiRow, KpiTile, MiniRing, nf } from "@/components/charts";
import { copy } from "@/lib/copy";
import { CHECK_KEYS } from "./CheckTick";
import type { ViewStatus } from "./DraftCard";

const c = copy.outreach;

export const STATUS_VAR: Record<ViewStatus, string> = {
  pending: "var(--ink-3)",
  approved: "var(--good)",
  rejected: "var(--bad)",
};

type Props = { drafts: Draft[]; statusOf: (d: Draft) => ViewStatus };

function counts({ drafts, statusOf }: Props) {
  const by = { pending: 0, approved: 0, rejected: 0 } as Record<ViewStatus, number>;
  for (const d of drafts) by[statusOf(d)] += 1;
  const email = drafts.filter((d) => d.channel === "email").length;
  const checksPassed = drafts.reduce((s, d) => s + CHECK_KEYS.filter((k) => d.checks[k]).length, 0);
  const checksTotal = drafts.length * CHECK_KEYS.length;
  const allPass = drafts.filter((d) => CHECK_KEYS.every((k) => d.checks[k])).length;
  return { by, email, linkedin: drafts.length - email, checksPassed, checksTotal, allPass };
}

/** Five tiles: drafts, pending, approved, rejected, checks passed. Counted from the returned drafts. */
export function OutreachKpis(props: Props) {
  const n = props.drafts.length;
  const k = counts(props);
  const share = (v: number) => (n > 0 ? v / n : 0);
  return (
    <KpiRow label={c.kpiTitle} className="lg:grid-cols-5">
      <KpiTile label={c.kpiDrafts} value={nf.format(n)} sub={c.channelSub(k.email, k.linkedin)} visual={<span aria-hidden className="block size-9" />} />
      {(["pending", "approved", "rejected"] as const).map((s) => (
        <KpiTile
          key={s}
          label={c.counts[s]}
          value={nf.format(k.by[s])}
          sub={c.shareSub(n)}
          visual={<MiniRing value={share(k.by[s])} color={STATUS_VAR[s]} />}
        />
      ))}
      <KpiTile
        label={c.kpiChecks}
        value={nf.format(k.checksPassed)}
        unit={`/ ${nf.format(k.checksTotal)}`}
        sub={c.allPassSub(k.allPass)}
        visual={<MiniRing value={k.checksTotal ? k.checksPassed / k.checksTotal : 0} color="var(--good)" />}
      />
    </KpiRow>
  );
}

/** Status donut, checks by rule and channel split, side by side. */
export function OutreachCharts(props: Props) {
  const { drafts } = props;
  const k = counts(props);
  const status = (["pending", "approved", "rejected"] as const).map((s) => ({
    key: s,
    label: c.counts[s],
    value: k.by[s],
    color: STATUS_VAR[s],
  }));
  const rules = CHECK_KEYS.map((key) => ({
    key,
    label: c.tickShort[key],
    value: drafts.filter((d) => d.checks[key]).length,
    color: "var(--good)",
  }));
  const channels = [
    { key: "email", label: c.channels.email, value: k.email },
    { key: "linkedin", label: c.channels.linkedin, value: k.linkedin },
  ];
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <ChartPanel title={c.statusTitle}>
        <Donut title={c.statusAria} data={status} centerValue={nf.format(drafts.length)} centerLabel={c.kpiDrafts} />
      </ChartPanel>
      <ChartPanel title={c.checksTitle} hint={c.allPassSub(k.allPass)} aside={<span className="num font-mono text-label text-ink-3">{nf.format(drafts.length)}</span>}>
        <BarChart title={c.checksAria} data={rules} />
      </ChartPanel>
      <ChartPanel title={c.channelTitle} className="md:col-span-2 xl:col-span-1">
        <BarChart title={c.channelAria} data={channels} />
      </ChartPanel>
    </div>
  );
}
