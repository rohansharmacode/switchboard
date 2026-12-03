// Mock implementation of SwitchboardApi. No network, no backend.
import type { MockControls, ProspectFilters, SwitchboardApi } from "../api";
import { ApiResponseError } from "../errors";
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
  PRICE_LIST,
  reset as resetState,
  topupCredits,
} from "./state";
import { planCost, subscribe } from "./stream";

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

function visibleDraft(rec: CampaignRecord, d: Draft): Draft {
  const edit = rec.draftEdits.get(d.id);
  const checks = edit ? runChecks(edit.subject, edit.body, d.checks) : d.checks;
  return { ...d, ...edit, checks, status: rec.draftStatus.get(d.id) ?? d.status };
}

// Draft ids keep their dataset prefix. The newest campaign of that preset owns them.
const created: CampaignRecord[] = [];

function mustDraft(draftId: string): { rec: CampaignRecord; draft: Draft } {
  const m = /^drf_(creem|keenable|verda)_/.exec(draftId);
  if (m) {
    const rec = [...created].reverse().find((r) => r.dataset.preset === m[1]) ?? getRecord(`cmp_${m[1]}_replay`);
    const draft = rec?.dataset.drafts.find((d) => d.id === draftId);
    if (rec && draft) return { rec, draft };
  }
  throw new ApiResponseError(404, "not_found", `Draft ${draftId} not found`);
}

export const mockApi: SwitchboardApi = {
  createCampaign: (input) =>
    latency<Campaign>(() => {
      const preset = pickPreset(input);
      const ds = DATASETS[preset];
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
      const probe = newRecord({ ...ds.campaign }, ds, false);
      const { gross, refunds } = planCost(probe);
      const max = gross;
      const min = Math.round((gross - refunds) * 0.7);
      return { credits_min: min, credits_max: max, basis: "price list x expected calls" };
    }),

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
      rec.draftStatus.set(draftId, "approved");
      return visibleDraft(rec, draft);
    }),

  rejectDraft: (draftId) =>
    latency(() => {
      const { rec, draft } = mustDraft(draftId);
      rec.draftStatus.set(draftId, "rejected");
      return visibleDraft(rec, draft);
    }),

  patchDraft: (draftId, patch) =>
    latency(() => {
      const { rec, draft } = mustDraft(draftId);
      rec.draftEdits.set(draftId, patch);
      return visibleDraft(rec, draft);
    }),

  getWallet: () => latency(() => ({ balance: getBalance(), ledger: getLedger() })),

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
