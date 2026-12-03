"use client";

import type { Counters, Money, Roi } from "@/lib/api/types";
import { KpiRow, KpiTile } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Tip } from "@/components/ui/tooltip";
import { useTickUp } from "@/components/ui/use-tick-up";
import { copy } from "@/lib/copy";
import { usd } from "@/components/verda/format";

const nf = new Intl.NumberFormat("en-US");

function formatMoney(m: Money): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: m.currency, maximumFractionDigits: 0 }).format(
    m.amount / 100,
  );
}

function Ticking({ value }: { value: number }) {
  return <>{nf.format(useTickUp(value))}</>;
}

function Value({ value }: { value: number | string | undefined | null }) {
  if (value === undefined || value === null) {
    return <span className="font-sans text-small font-normal tracking-normal text-ink-3">{copy.campaign.roiNotReady}</span>;
  }
  return typeof value === "number" ? <Ticking value={value} /> : <>{value}</>;
}

/** Sub-line: where the number comes from, explained on hover, with the estimate badge when it applies. */
function Sub({ text, tooltip, estimate = false }: { text: string; tooltip: string; estimate?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Tip content={tooltip} className="min-w-0">
        <span className="truncate underline decoration-rule decoration-dotted underline-offset-4">{text}</span>
      </Tip>
      {estimate && (
        <Badge variant="warn" className="px-1.5 py-0.5 font-mono text-micro tracking-[0.06em] uppercase">
          {copy.roi.estimate}
        </Badge>
      )}
    </span>
  );
}

type RoiPanelProps = {
  roi?: Roi;
  /** Live stream counters. Used for credits spent only when roi is absent. */
  counters: Counters | null;
};

/** Return on credits strip: five figures from the ROI report; credits come live from the run until it arrives. */
export function RoiPanel({ roi, counters }: RoiPanelProps) {
  const creditsSpent = roi ? roi.credits_spent : counters?.credits_spent;
  const t = copy.roi.tooltips;
  const src = roi ? copy.roi.reportSub : copy.roi.liveSub;
  const llmCost = roi?.llm_cost_usd;
  const llmCalls = roi?.llm_calls;
  return (
    <KpiRow label={copy.roi.title} className={llmCost !== undefined ? "lg:grid-cols-6" : "lg:grid-cols-5"}>
      <KpiTile
        label={copy.roi.creditsSpent}
        value={<Value value={creditsSpent} />}
        sub={
          creditsSpent !== undefined ? (
            <Sub text={src} tooltip={roi ? t.creditsSpent : `${t.creditsLive} ${copy.campaign.roiFallbackNote}`} estimate={!roi} />
          ) : undefined
        }
      />
      <KpiTile
        label={copy.roi.qualifiedLeads}
        value={<Value value={roi?.qualified_leads} />}
        sub={roi ? <Sub text={src} tooltip={copy.roi.qualifiedLeadsTooltip} /> : undefined}
      />
      <KpiTile
        label={copy.roi.costPerQualifiedLead}
        value={<Value value={roi?.cost_per_qualified_lead} />}
        sub={roi?.cost_per_qualified_lead != null ? <Sub text={src} tooltip={t.costPerQualifiedLead} /> : undefined}
      />
      <KpiTile
        label={copy.roi.offers}
        value={<Value value={roi?.offers_sent} />}
        sub={roi ? <Sub text={src} tooltip={t.offers} /> : undefined}
      />
      <KpiTile
        label={copy.roi.pipelineValue}
        value={<Value value={roi?.pipeline_value ? formatMoney(roi.pipeline_value) : undefined} />}
        sub={
          roi?.pipeline_value ? (
            <Sub text={src} tooltip={t.pipelineValue} estimate={roi.pipeline_value_is_estimate} />
          ) : undefined
        }
      />
      {llmCost !== undefined && (
        <KpiTile
          label={copy.verda.roi.cost}
          value={<span data-testid="roi-llm-cost" className="text-title">{usd(llmCost)}</span>}
          sub={
            <Sub
              text={llmCalls !== undefined ? copy.verda.roi.callsSub(llmCalls) : src}
              tooltip={copy.verda.roi.costTooltip}
            />
          }
        />
      )}
    </KpiRow>
  );
}
