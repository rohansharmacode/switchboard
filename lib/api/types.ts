// Zod schemas for every Switchboard API response.
// Source of truth: docs/API_CONTRACT.md (v0.1). Change that file first.
// Live responses are validated with these schemas in lib/api/client.ts.
import { z } from "zod";

// Shared primitives

export const IsoDateTime = z.string().datetime({ offset: true });
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const Credits = z.number().int();

export const Money = z.object({
  amount: z.number().int(), // minor units, for example cents
  currency: z.string().length(3),
});
export type Money = z.infer<typeof Money>;

export const Source = z.enum(["keenable", "builtwith", "creem", "llm", "system"]);
export type Source = z.infer<typeof Source>;

// Errors and 402

export const Pack = z.object({
  id: z.string(),
  credits: Credits,
  price: Money,
});
export type Pack = z.infer<typeof Pack>;

export const PaymentRequired = z.object({
  error: z.literal("payment_required"),
  balance: Credits,
  required: Credits,
  checkout_url: z.string().min(1), // absolute CREEM URL live, relative /mock-checkout in mock
  packs: z.array(Pack),
});
export type PaymentRequired = z.infer<typeof PaymentRequired>;

export const ApiError = z.object({
  error: z.string(),
  message: z.string().optional(),
});
export type ApiError = z.infer<typeof ApiError>;

// Campaign

export const CampaignStatus = z.enum(["queued", "running", "done", "failed", "paused_payment"]);
export const Preset = z.enum(["creem", "keenable", "verda"]);
export type Preset = z.infer<typeof Preset>;

export const Roi = z.object({
  credits_spent: Credits,
  qualified_leads: z.number().int().nonnegative(),
  cost_per_qualified_lead: z.number().nonnegative().nullable(),
  offers_sent: z.number().int().nonnegative(),
  pipeline_value: Money.nullable(),
  pipeline_value_is_estimate: z.boolean(),
  // Verda LLM usage for this campaign. Optional: older reports leave them out.
  llm_calls: z.number().int().nonnegative().optional(),
  llm_cost_usd: z.number().nonnegative().optional(),
});
export type Roi = z.infer<typeof Roi>;

export const Campaign = z.object({
  id: z.string(),
  product_name: z.string(),
  product_url: z.string().url().optional(),
  status: CampaignStatus,
  created_at: IsoDateTime.optional(),
  roi: Roi.optional(),
  replay: z.boolean().optional(),
});
export type Campaign = z.infer<typeof Campaign>;

export const CreateCampaignInput = z.object({
  product_url: z.string().url(),
  region: z.string().optional(),
  icp: z.string().optional(),
  preset: Preset.optional(),
});
export type CreateCampaignInput = z.infer<typeof CreateCampaignInput>;

export const Estimate = z.object({
  credits_min: Credits,
  credits_max: Credits,
  basis: z.string(),
});
export type Estimate = z.infer<typeof Estimate>;

// Run stream (SSE)

export const Stage = z.enum([
  "competitors",
  "triggers",
  "prospects",
  "evidence",
  "offers",
  "outreach",
  "pipeline",
  "done",
]);
export type Stage = z.infer<typeof Stage>;

export const Counters = z.object({
  keenable_calls: z.number().int().nonnegative(),
  builtwith_lookups: z.number().int().nonnegative(),
  credits_spent: Credits,
  credits_refunded: Credits.default(0),
  // Verda LLM usage so far. Optional: older streams leave them out.
  llm_calls: z.number().int().nonnegative().optional(),
  llm_cost_usd: z.number().nonnegative().optional(),
});
export type Counters = z.infer<typeof Counters>;

// One LLM call, on events where source is "llm". Our internal cost, not the customer's credits.
export const LlmCall = z.object({
  model: z.string(),
  latency_ms: z.number().nonnegative(),
  tokens: z.number().int().nonnegative(),
  cost_usd: z.number().nonnegative(),
});
export type LlmCall = z.infer<typeof LlmCall>;

export const RunEvent = z.object({
  id: z.string(),
  ts: IsoDateTime,
  stage: Stage,
  step: z.string(),
  message: z.string(),
  source: Source,
  credits_delta: Credits,
  counters: Counters,
  payment: PaymentRequired.optional(),
  llm: LlmCall.optional(),
  checkout_url: z.string().optional(),
  reason: z.string().optional(),
  simulated: z.boolean().optional(),
});
export type RunEvent = z.infer<typeof RunEvent>;

// Competitors and switch triggers

export const TriggerType = z.enum(["price_increase", "limit_cut", "feature_removed", "terms_change", "price_change", "tech_removed", "tech_installed"]);
export type TriggerType = z.infer<typeof TriggerType>;

export const Trigger = z.object({
  id: z.string(),
  type: TriggerType,
  magnitude_text: z.string(),
  effective_date: IsoDate.nullable().optional(),
  before_quote: z.string().nullable(),
  after_quote: z.string().nullable(),
  before_acquired_at: IsoDateTime.nullable(),
  after_acquired_at: IsoDateTime.nullable(),
  source_url: z.string().url(),
  before_snapshot_url: z.string().url().nullable().optional(),
  after_snapshot_url: z.string().url().nullable().optional(),
});
export type Trigger = z.infer<typeof Trigger>;

export const Competitor = z.object({
  name: z.string(),
  domain: z.string(),
  pricing_summary: z.string(),
  triggers: z.array(Trigger),
  history_available: z.boolean().default(true),
});
export type Competitor = z.infer<typeof Competitor>;

// Prospects and evidence

export const EvidenceKind = z.enum(["review", "alternatives_post", "job_ad", "complaint", "social", "other"]);

export const Evidence = z.object({
  id: z.string().optional(),
  kind: EvidenceKind,
  quote: z.string().nullable(),
  source: z.enum(["keenable", "builtwith"]).optional(),
  url: z.string().url(),
  acquired_at: IsoDateTime,
});
export type Evidence = z.infer<typeof Evidence>;

export const Tech = z.object({
  name: z.string(),
  first_seen: IsoDate,
  last_seen: IsoDate,
});
export type Tech = z.infer<typeof Tech>;

export const ProspectStatus = z.enum(["new", "qualified", "unqualified", "offered", "won"]);
export type ProspectStatus = z.infer<typeof ProspectStatus>;

export const Prospect = z.object({
  id: z.string(),
  company: z.string(),
  domain: z.string(),
  competitor_used: z.string(),
  trigger_id: z.string().nullable().optional(),
  tech: z.array(Tech),
  intent_score: z.number().int().min(0).max(100),
  evidence: z.array(Evidence),
  status: ProspectStatus,
  credits_refunded: Credits.default(0),
  qualification_reason: z.string().optional(),
  disqualify_reason: z.string().nullable().optional(),
});
export type Prospect = z.infer<typeof Prospect>;

// Offer (DEFERRED: CREEM is only credits and payments for now)

export const Offer = z.object({
  id: z.string().optional(),
  prospect_id: z.string().optional(),
  trigger_id: z.string().nullable().optional(),
  discount_code: z.string(),
  percent_off: z.number().int().min(1).max(100),
  months: z.number().int().positive(),
  checkout_url: z.string().min(1), // absolute CREEM URL live, relative /mock-checkout in mock
  rationale: z.string(),
  test_mode: z.boolean(),
});
export type Offer = z.infer<typeof Offer>;

// Outreach

export const DraftStatus = z.enum(["pending", "approved", "rejected", "queued"]);
export const Draft = z.object({
  id: z.string(),
  prospect_id: z.string(),
  channel: z.enum(["email", "linkedin"]),
  subject: z.string(),
  body: z.string(),
  checks: z.object({
    opt_out_link: z.boolean(),
    evidence_linked: z.boolean(),
    not_on_dnc_list: z.boolean(),
  }),
  status: DraftStatus,
});
export type Draft = z.infer<typeof Draft>;

export const DraftPatch = z.object({ subject: z.string(), body: z.string() });
export type DraftPatch = z.infer<typeof DraftPatch>;

// Pipeline (DEFERRED: webhook-driven funnel)

export const PipelineEvent = z.object({
  id: z.string(),
  ts: IsoDateTime,
  type: z.enum(["offer_sent", "checkout_opened", "paid"]),
  prospect_id: z.string(),
  offer_id: z.string().optional(),
  amount: Money.optional(),
});
export type PipelineEvent = z.infer<typeof PipelineEvent>;

export const Pipeline = z.object({
  funnel: z.object({
    prospects: z.number().int().nonnegative(),
    qualified: z.number().int().nonnegative(),
    offered: z.number().int().nonnegative(),
    checkout_opened: z.number().int().nonnegative(),
    paid: z.number().int().nonnegative(),
  }),
  events: z.array(PipelineEvent),
});
export type Pipeline = z.infer<typeof Pipeline>;

// Wallet and pricing

export const LedgerEntry = z.object({
  id: z.string().optional(),
  ts: IsoDateTime,
  action: z.string(),
  credits: Credits, // negative for debit, positive for refund and topup
  kind: z.enum(["debit", "refund", "topup"]),
  campaign_id: z.string().nullable().optional(),
  prospect_id: z.string().nullable().optional(),
});
export type LedgerEntry = z.infer<typeof LedgerEntry>;

export const Wallet = z.object({
  balance: Credits,
  ledger: z.array(LedgerEntry),
  packs: z.array(Pack).optional(), // top-up packs; also sent inside every 402 body
});
export type Wallet = z.infer<typeof Wallet>;

export const TopupResponse = z.object({ checkout_url: z.string().min(1) });
export type TopupResponse = z.infer<typeof TopupResponse>;

export const PriceItem = z.object({
  action: z.string(),
  label: z.string().optional(),
  credits: Credits,
});
export type PriceItem = z.infer<typeof PriceItem>;
export const PriceList = z.array(PriceItem);
