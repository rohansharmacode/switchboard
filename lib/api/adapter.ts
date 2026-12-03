// Maps raw backend JSON to the shape in lib/api/types.ts.
// Backend shape drift is absorbed here and nowhere else.
// Every function is identity for now: the backend follows docs/API_CONTRACT.md.
// The result stays unknown on purpose: client.ts validates it with Zod.

export const adaptCampaign = (raw: unknown): unknown => raw;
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
export const adaptRunEvent = (raw: unknown): unknown => raw;
export const adaptPaymentRequired = (raw: unknown): unknown => raw;
export const adaptApiError = (raw: unknown): unknown => raw;
