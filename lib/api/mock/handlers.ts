// Mock implementation of SwitchboardApi. No network, no backend.
import type { MockControls, ProspectFilters, SwitchboardApi } from "../api";
import { ApiResponseError, PaymentRequiredError } from "../errors";
import type { Campaign, Competitor, CreateCampaignInput, Draft, Preset, Prospect } from "../types";
import {
  addRecord,
  CampaignRecord,
  DATASETS,
  getBalance,
  getLedger,
  getRecord,
  getTimeScale,
  newRecord,
  nextCampaignId,
  PACKS,
  paymentBody,
  PRICE_LIST,
  reset as resetState,
  topupCredits,
} from "./state";
import { estimateFor, subscribe } from "./stream";

async function latency<T>(value: () => T): Promise<T> {
  const ms = (150 + Math.random() * 250) * getTimeScale();
  await new Promise((r) => setTimeout(r, ms));
  return value();
}

function mustGet(id: string): CampaignRecord {
  const rec = getRecord(id);
  if (!rec) throw new ApiResponseError(404, "not_found", `Campaign ${id} not found`);
  return rec;
}

export function pickPreset(input: CreateCampaignInput): Preset {
  if (input.preset) return input.preset;
  const host = input.product_url.toLowerCase();
  if (host.includes("keenable")) return "keenable";
  if (host.includes("verda")) return "verda";
  return "creem";
}

function runChecks(subject: string, body: string, base: Draft["checks"]): Draft["checks"] {
  return {
    opt_out_link: /unsubscribe|reply stop/i.test(body),
    evidence_linked: /https?:\/\//i.test(body),
    not_on_dnc_list: base.not_on_dnc_list && subject.length > 0,
  };
}

// Draft ids include the campaign id, so actions change that campaign only.
const SEP = "__";
function visibleDraft(rec: CampaignRecord, d: Draft): Draft {
  const edit = rec.draftEdits.get(d.id);
  const checks = edit ? runChecks(edit.subject, edit.body, d.checks) : d.checks;
  return { ...d, ...edit, id: `${rec.campaign.id}${SEP}${d.id}`, checks, status: rec.draftStatus.get(d.id) ?? d.status };
}

const created: CampaignRecord[] = [];

function mustDraft(draftId: string): { rec: CampaignRecord; draft: Draft } {
  const [cid, baseId] = draftId.split(SEP);
  const rec = cid && baseId ? getRecord(cid) : undefined;
  const draft = rec?.dataset.drafts.find((d) => d.id === baseId);
  if (rec && draft) return { rec, draft };
  throw new ApiResponseError(404, "not_found", `Draft ${draftId} not found`);
}

export const mockApi: SwitchboardApi = {
  createCampaign: (input) =>
    latency<Campaign>(() => {
      const preset = pickPreset(input);
      const ds = DATASETS[preset];
      const min = estimateFor(newRecord({ ...ds.campaign }, ds, false)).min;
      if (getBalance() < min) throw new PaymentRequiredError(paymentBody(min));
      const campaign: Campaign = {
        ...ds.campaign,
        id: nextCampaignId(preset),
        product_url: input.product_url,
        status: "queued",
        created_at: new Date().toISOString(),
        replay: true,
      };
      const rec = newRecord(campaign, ds, false);
      addRecord(rec);
      created.push(rec);
      return { ...campaign };
    }),

  estimate: (input) =>
    latency(() => {
      const ds = DATASETS[pickPreset(input)];
      const { min, max } = estimateFor(newRecord({ ...ds.campaign }, ds, false));
      return { credits_min: min, credits_max: max, basis: "price list x expected calls" };
    }),

  listCampaigns: () => latency(() => [...created].reverse().map((rec) => ({ ...rec.campaign }))),

  rerunCampaign: (id) => mockApi.createCampaign({ product_url: mustGet(id).campaign.product_url ?? "" }),

  getCampaign: (id) => latency(() => ({ ...mustGet(id).campaign })),

  getCompetitors: (id) =>
    latency<Competitor[]>(() => {
      const rec = mustGet(id);
      if (rec.reveal.all) return rec.dataset.competitors;
      return rec.dataset.competitors.slice(0, rec.reveal.competitors).map((c) => ({
        ...c,
        triggers: c.triggers.filter((t) => rec.reveal.triggers.has(t.id)),
      }));
    }),

  getProspects: (id, filters?: ProspectFilters) =>
    latency<Prospect[]>(() => {
      const rec = mustGet(id);
      let list = rec.dataset.prospects.flatMap((p): Prospect[] => {
        if (rec.reveal.all || rec.reveal.prospects.get(p.id) === "final") return [p];
        if (rec.reveal.prospects.get(p.id) === "found") {
          return [{ ...p, status: "new", intent_score: 0, evidence: [], credits_refunded: 0 }];
        }
        return [];
      });
      if (filters?.competitor) list = list.filter((p) => p.competitor_used === filters.competitor);
      if (filters?.min_score !== undefined) list = list.filter((p) => p.intent_score >= filters.min_score!);
      return list;
    }),

  getOutreach: (id) =>
    latency<Draft[]>(() => {
      const rec = mustGet(id);
      const drafts = rec.reveal.all ? rec.dataset.drafts : rec.dataset.drafts.slice(0, rec.reveal.drafts);
      return drafts.map((d) => visibleDraft(rec, d));
    }),

  approveDraft: (draftId) =>
    latency(() => {
      const { rec, draft } = mustDraft(draftId);
      rec.draftStatus.set(draft.id, "approved");
      return visibleDraft(rec, draft);
    }),

  rejectDraft: (draftId) =>
    latency(() => {
      const { rec, draft } = mustDraft(draftId);
      rec.draftStatus.set(draft.id, "rejected");
      return visibleDraft(rec, draft);
    }),

  patchDraft: (draftId, patch) =>
    latency(() => {
      const { rec, draft } = mustDraft(draftId);
      rec.draftEdits.set(draft.id, patch);
      return visibleDraft(rec, draft);
    }),

  getWallet: () => latency(() => ({ balance: getBalance(), ledger: getLedger(), packs: PACKS })),

  topup: (packId) =>
    latency(() => {
      if (!PACKS.some((p) => p.id === packId)) throw new ApiResponseError(404, "not_found", `Pack ${packId} not found`);
      return { checkout_url: `/mock-checkout?pack=${packId}` };
    }),

  getPricing: () => latency(() => PRICE_LIST.map((p) => ({ ...p }))),

  subscribeRun: (campaignId, handlers, lastEventId) => subscribe(campaignId, handlers, lastEventId),
};

export const mockControls: MockControls = {
  completeTopup: (packId) =>
    latency(() => {
      if (!topupCredits(packId)) throw new ApiResponseError(404, "not_found", `Pack ${packId} not found`);
    }),
  reset: () => {
    created.length = 0;
    resetState();
  },
};
