// Shared builder for the mock datasets. Fixture files pass compact specs.
import type { Campaign, Competitor, Draft, Evidence, Preset, Prospect, Trigger } from "../../types";

export interface Dataset {
  preset: Preset;
  campaign: Campaign;
  competitors: Competitor[];
  prospects: Prospect[];
  drafts: Draft[];
}

export type TriggerSpec = [
  type: Trigger["type"],
  magnitude: string,
  effective: string,
  beforeQuote: string,
  afterQuote: string,
  beforeAt: string,
  afterAt: string,
  path: string,
];

export interface CompetitorSpec {
  name: string;
  domain: string;
  pricing: string;
  history: boolean;
  triggers: TriggerSpec[];
}

export type EvidenceTemplate = [kind: Evidence["kind"], quote: string];

// [company, domain, competitorIndex, triggerIndex or -1, score, status, techFirstSeen, techLastSeen, evidenceCount]
export type ProspectSpec = [
  company: string,
  domain: string,
  competitor: number,
  trigger: number,
  score: number,
  status: Prospect["status"],
  firstSeen: string,
  lastSeen: string,
  evidenceCount: number,
];

// [prospectIndex, channel, subject, body, failingCheck]
export type DraftSpec = [
  prospect: number,
  channel: Draft["channel"],
  subject: string,
  body: string,
  fail?: "opt_out_link" | "evidence_linked" | "not_on_dnc_list",
];

export interface DatasetSpec {
  preset: Preset;
  productName: string;
  productUrl: string;
  competitors: CompetitorSpec[];
  evidencePool: EvidenceTemplate[];
  extraTech: string;
  prospects: ProspectSpec[];
  drafts: DraftSpec[];
}

const iso = (d: string) => `${d}T00:00:00Z`;

export function buildDataset(s: DatasetSpec): Dataset {
  const p = s.preset;
  const competitors: Competitor[] = s.competitors.map((c, ci) => ({
    name: c.name,
    domain: c.domain,
    pricing_summary: c.pricing,
    history_available: c.history,
    triggers: c.triggers.map((t, ti) => ({
      id: `trg_${p}_${ci}${ti}`,
      type: t[0],
      magnitude_text: t[1],
      effective_date: t[2],
      before_quote: t[3],
      after_quote: t[4],
      before_acquired_at: iso(t[5]),
      after_acquired_at: iso(t[6]),
      source_url: `https://${c.domain}/${t[7]}`,
      before_snapshot_url: `https://web.archive.example.com/${t[5].replaceAll("-", "")}/${c.domain}/${t[7]}`,
      after_snapshot_url: `https://web.archive.example.com/${t[6].replaceAll("-", "")}/${c.domain}/${t[7]}`,
    })),
  }));

  const prospects: Prospect[] = s.prospects.map((ps, i) => {
    const [company, domain, ci, ti, score, status, first, last, nEv] = ps;
    const comp = competitors[ci];
    const trig = ti >= 0 ? comp.triggers[ti] : undefined;
    const evidence: Evidence[] = Array.from({ length: nEv }, (_, j) => {
      const [kind, quote] = s.evidencePool[(i * 2 + j) % s.evidencePool.length];
      const month = String(9 + ((i + j) % 3)).padStart(2, "0");
      const day = String(2 + ((i * 3 + j * 5) % 24)).padStart(2, "0");
      return {
        id: `evd_${p}_${i}_${j}`,
        kind,
        quote,
        url: `https://${kind === "job_ad" ? "jobs" : "forum"}.example.com/${p}/${i}-${j}`,
        acquired_at: iso(`2026-${month}-${day}`),
      };
    });
    return {
      id: `pro_${p}_${i}`,
      company,
      domain,
      competitor_used: comp.domain,
      trigger_id: trig?.id ?? null,
      tech: [
        { name: comp.name, first_seen: first, last_seen: last },
        { name: s.extraTech, first_seen: "2024-03-01", last_seen: last },
      ],
      intent_score: score,
      evidence,
      status,
      credits_refunded: status === "unqualified" ? 5 : 0,
    };
  });

  const drafts: Draft[] = s.drafts.map((d, i) => {
    const [pi, channel, subject, body, fail] = d;
    const checks = {
      opt_out_link: fail !== "opt_out_link",
      evidence_linked: fail !== "evidence_linked",
      not_on_dnc_list: fail !== "not_on_dnc_list",
    };
    return { id: `drf_${p}_${i}`, prospect_id: prospects[pi].id, channel, subject, body, checks, status: "pending" };
  });

  return {
    preset: p,
    campaign: {
      id: `cmp_${p}_replay`,
      product_name: s.productName,
      product_url: s.productUrl,
      status: "done",
      created_at: "2026-12-03T12:00:00Z",
      replay: true,
    },
    competitors,
    prospects,
    drafts,
  };
}

export const UNSUB = "Unsubscribe: https://example.com/unsubscribe";
