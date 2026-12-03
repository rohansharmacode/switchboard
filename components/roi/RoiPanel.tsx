import type { Counters, Money, Roi } from "@/lib/api/types";
import { Badge } from "@/components/ui/badge";
import { copy } from "@/lib/copy";

const nf = new Intl.NumberFormat("en-US");

function formatMoney(m: Money): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: m.currency, maximumFractionDigits: 0 }).format(
    m.amount / 100,
  );
}

function Cell({ label, value, estimate = false }: { label: string; value: string; estimate?: boolean }) {
  return (
    <div className="flex flex-col gap-2 p-5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="label">{label}</span>
        {estimate && <Badge variant="warn">{copy.roi.estimate}</Badge>}
      </div>
      <span className="num text-title font-semibold tracking-tight">{value}</span>
    </div>
  );
}

type RoiPanelProps = {
  roi?: Roi;
  /** Live stream counters. Used for credits spent only when roi is absent. */
  counters: Counters | null;
};

export function RoiPanel({ roi, counters }: RoiPanelProps) {
  const pending = copy.campaign.roiNotReady;
  const creditsSpent = roi ? roi.credits_spent : counters?.credits_spent;
  return (
    <section aria-label={copy.roi.title} className="border border-rule">
      <div className="flex items-baseline justify-between border-b border-rule bg-paper-2 px-5 py-2">
        <h2 className="label">{copy.roi.title}</h2>
        {!roi && counters && <span className="text-small text-ink-3">{copy.campaign.roiFallbackNote}</span>}
      </div>
      <div className="grid grid-cols-2 divide-rule-soft sm:grid-cols-4 sm:divide-x">
        <Cell
          label={copy.roi.creditsSpent}
          value={creditsSpent === undefined ? pending : nf.format(creditsSpent)}
          estimate={!roi && creditsSpent !== undefined}
        />
        <Cell
          label={copy.roi.costPerQualifiedLead}
          value={roi?.cost_per_qualified_lead != null ? nf.format(roi.cost_per_qualified_lead) : pending}
        />
        <Cell label={copy.roi.offers} value={roi ? nf.format(roi.offers_sent) : pending} />
        <Cell
          label={copy.roi.pipelineValue}
          value={roi?.pipeline_value ? formatMoney(roi.pipeline_value) : pending}
          estimate={!!roi?.pipeline_value && roi.pipeline_value_is_estimate}
        />
      </div>
    </section>
  );
}
