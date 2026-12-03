// Maps raw backend JSON to the shape in lib/api/types.ts.
// Backend shape drift is absorbed here and nowhere else.
// Most functions are identity: the backend follows docs/API_CONTRACT.md.
// Checked field by field against backend/main.py; __tests__/live-backend.test.ts feeds captured
// backend payloads through this file. Extra backend fields (prospect qualified, disqualify_reason)
// are dropped by Zod.
// The result stays unknown on purpose: client.ts validates it with Zod.

// Run events: the backend proposal (docs/VERDA_SWAP.md section 7) sends split token counts
// and USD amounts as strings. Fold them into the LlmCall and Counters shapes; pass the rest through.
const num = (v: unknown): unknown => (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : v);
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

export const adaptCampaign = (raw: unknown): unknown => {
  if (!isObj(raw) || !isObj(raw.roi) || raw.roi.llm_cost_usd === undefined) return raw;
  return { ...raw, roi: { ...raw.roi, llm_cost_usd: num(raw.roi.llm_cost_usd) } };
};
export const adaptCampaigns = (raw: unknown): unknown => (Array.isArray(raw) ? raw.map(adaptCampaign) : raw);
export const adaptEstimate = (raw: unknown): unknown => raw;
export const adaptCompetitors = (raw: unknown): unknown => raw;
export const adaptProspects = (raw: unknown): unknown => raw;
export const adaptOutreach = (raw: unknown): unknown => raw;
export const adaptDraft = (raw: unknown): unknown => raw;
export const adaptWallet = (raw: unknown): unknown => raw;
export const adaptTopup = (raw: unknown): unknown => raw;
// GET /api/pricing: a bare array, or an object with the array under items or prices.
export const adaptPricing = (raw: unknown): unknown => {
  if (Array.isArray(raw) || typeof raw !== "object" || raw === null) return raw;
  const obj = raw as { items?: unknown; prices?: unknown };
  if (Array.isArray(obj.items)) return obj.items;
  if (Array.isArray(obj.prices)) return obj.prices;
  return raw;
};
// llm_step events on main carry no llm block. Draft PR #18 (claude/live-backend) sends
// llm {provider, region, model, fallback, latency_ms, input_tokens, output_tokens, cache_read_tokens,
// tokens, cost_usd} and adds counters.llm_calls and counters.llm_cost_usd. Every field is optional:
// an llm block without model, latency_ms, tokens and cost_usd is dropped (never filled in), so the
// event itself still parses. A counter that is not a number is dropped the same way.
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const LLM_REQUIRED = ["latency_ms", "tokens", "cost_usd"] as const;
const adaptLlm = (raw: Obj): Obj | undefined => {
  const llm: Obj = { ...raw };
  for (const key of [...LLM_REQUIRED, "input_tokens", "output_tokens", "cache_read_tokens"]) {
    if (llm[key] !== undefined) llm[key] = num(llm[key]);
  }
  if (llm.tokens === undefined && isNum(llm.input_tokens) && isNum(llm.output_tokens)) {
    llm.tokens = llm.input_tokens + llm.output_tokens;
  }
  const complete = typeof llm.model === "string" && LLM_REQUIRED.every((key) => isNum(llm[key]));
  return complete ? llm : undefined;
};
const adaptCounters = (raw: Obj): Obj => {
  const counters: Obj = { ...raw };
  for (const key of ["llm_calls", "llm_cost_usd"]) {
    if (counters[key] === undefined) continue;
    counters[key] = num(counters[key]);
    if (!isNum(counters[key])) delete counters[key];
  }
  return counters;
};
export const adaptRunEvent = (raw: unknown): unknown => {
  if (!isObj(raw)) return raw;
  const out: Obj = { ...raw };
  if ("llm" in out) {
    const llm = isObj(raw.llm) ? adaptLlm(raw.llm) : undefined;
    if (llm) out.llm = llm;
    else delete out.llm;
  }
  if (isObj(raw.counters)) out.counters = adaptCounters(raw.counters);
  return out;
};
export const adaptPaymentRequired = (raw: unknown): unknown => raw;
export const adaptApiError = (raw: unknown): unknown => raw;
