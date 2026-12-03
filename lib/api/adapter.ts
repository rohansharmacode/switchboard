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
export const adaptRunEvent = (raw: unknown): unknown => {
  if (!isObj(raw)) return raw;
  const out: Obj = { ...raw };
  if (isObj(raw.llm)) {
    const llm: Obj = { ...raw.llm, cost_usd: num(raw.llm.cost_usd) };
    if (llm.tokens === undefined && typeof llm.input_tokens === "number" && typeof llm.output_tokens === "number") {
      llm.tokens = llm.input_tokens + llm.output_tokens;
    }
    out.llm = llm;
  }
  if (isObj(raw.counters) && raw.counters.llm_cost_usd !== undefined) {
    out.counters = { ...raw.counters, llm_cost_usd: num(raw.counters.llm_cost_usd) };
  }
  return out;
};
export const adaptPaymentRequired = (raw: unknown): unknown => raw;
export const adaptApiError = (raw: unknown): unknown => raw;
