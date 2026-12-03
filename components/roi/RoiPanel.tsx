"use client";

import type { Counters, Money, Roi } from "@/lib/api/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";
import { SectionHeader } from "@/components/ui/section-header";
import { Tip } from "@/components/ui/tooltip";
import { useTickUp } from "@/components/ui/use-tick-up";
import { copy } from "@/lib/copy";

const nf = new Intl.NumberFormat("en-US");

function formatMoney(m: Money): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: m.currency, maximumFractionDigits: 0 }).format(
    m.amount / 100,
  );
}

function Ticking({ value }: { value: number }) {
  return <>{nf.format(useTickUp(value))}</>;
}

type CellProps = {
  label: string;
  tooltip: string;
  /** A number ticks up; a string shows as is. Undefined shows the pending note. */
  value?: number | string;
  estimate?: boolean;
};

function Cell({ label, tooltip, value, estimate = false }: CellProps) {
  const pending = value === undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1 px-4 py-2.5">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <Tip content={tooltip} className="min-w-0">
          <span className="block truncate text-label font-medium text-ink-2 underline decoration-rule decoration-dotted underline-offset-4">
            {label}
          </span>
        </Tip>
        {estimate && (
          <Badge variant="warn" className="px-1.5 py-0.5 font-mono text-micro tracking-[0.06em] uppercase">
            {copy.roi.estimate}
          </Badge>
        )}
      </div>
      <span
        className={cn(
          "num font-mono font-medium tracking-[-0.03em]",
          pending ? "font-sans text-small font-normal tracking-normal text-ink-3" : "text-[1.5rem] leading-none text-ink",
        )}
      >
        {pending ? copy.campaign.roiNotReady : typeof value === "number" ? <Ticking value={value} /> : value}
      </span>
    </div>
  );
}

type RoiPanelProps = {
  roi?: Roi;
  /** Live stream counters. Used for credits spent only when roi is absent. */
  counters: Counters | null;
};

export function RoiPanel({ roi, counters }: RoiPanelProps) {
  const creditsSpent = roi ? roi.credits_spent : counters?.credits_spent;
  const t = copy.roi.tooltips;
  return (
    <section aria-label={copy.roi.title} className="flex flex-col gap-2">
      <SectionHeader
        label={copy.roi.title}
        aside={
          !roi && counters ? (
            <Tip content={copy.campaign.roiFallbackNote} side="left">
              <span className="grid size-5 place-items-center rounded-full border border-rule-soft font-mono text-micro text-ink-3">
                ?
              </span>
            </Tip>
          ) : undefined
        }
      />
      <div className="glass grid grid-cols-2 divide-rule-faint max-sm:[&>*:nth-child(n+3)]:border-t sm:grid-cols-4 sm:divide-x [&>*]:border-rule-faint">
        <Cell
          label={copy.roi.creditsSpent}
          tooltip={roi ? t.creditsSpent : t.creditsLive}
          value={creditsSpent}
          estimate={!roi && creditsSpent !== undefined}
        />
        <Cell
          label={copy.roi.costPerQualifiedLead}
          tooltip={t.costPerQualifiedLead}
          value={roi?.cost_per_qualified_lead ?? undefined}
        />
        <Cell label={copy.roi.offers} tooltip={t.offers} value={roi?.offers_sent} />
        <Cell
          label={copy.roi.pipelineValue}
          tooltip={t.pipelineValue}
          value={roi?.pipeline_value ? formatMoney(roi.pipeline_value) : undefined}
          estimate={!!roi?.pipeline_value && roi.pipeline_value_is_estimate}
        />
      </div>
    </section>
  );
}
