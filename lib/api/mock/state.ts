// In-memory demo state for mock mode. One module-level store, reset by reset().
import { PaymentRequiredError } from "../errors";
import type { Campaign, Draft, LedgerEntry, Pack, PaymentRequired, PriceItem, Preset, RunEvent } from "../types";
import { creemDataset } from "./fixtures/creem";
import type { Dataset } from "./fixtures/dataset";
import { keenableDataset } from "./fixtures/keenable";
import { verdaDataset } from "./fixtures/verda";

export const START_BALANCE = 120;
export const CHECKOUT_URL = "/mock-checkout";

export const PRICE_LIST: PriceItem[] = [
  { action: "keenable_search", label: "Web search", credits: 1 },
  { action: "timemachine_snapshot", label: "Time Machine snapshot", credits: 2 },
  { action: "builtwith_lookup", label: "Tech history lookup", credits: 3 },
  { action: "llm_step", label: "Analysis step", credits: 1 },
  { action: "qualify_prospect", label: "Qualify prospect", credits: 5 },
  { action: "draft_outreach", label: "Draft outreach", credits: 2 },
];

export const PACKS: Pack[] = [
  { id: "pack_500", credits: 500, price: { amount: 900, currency: "EUR" } },
  { id: "pack_2000", credits: 2000, price: { amount: 2900, currency: "EUR" } },
];

export const DATASETS: Record<Preset, Dataset> = {
  creem: creemDataset,
  keenable: keenableDataset,
  verda: verdaDataset,
};

export function priceOf(action: string): number {
  const item = PRICE_LIST.find((p) => p.action === action);
  if (!item) throw new Error(`Unknown action ${action}`);
  return item.credits;
}

export interface Reveal {
  all: boolean;
  competitors: number;
  triggers: Set<string>;
  prospects: Map<string, "found" | "final">;
  drafts: number;
}

export interface RunRecord {
  events: RunEvent[];
  listeners: Set<(e: RunEvent) => void>;
  started: boolean;
  finished: boolean;
  cancelled: boolean;
  wake?: () => void;
  errorListeners: Set<(e: unknown) => void>;
}

export interface CampaignRecord {
  campaign: Campaign;
  dataset: Dataset;
  reveal: Reveal;
  run: RunRecord;
  draftStatus: Map<string, Draft["status"]>;
  draftEdits: Map<string, { subject: string; body: string }>;
}

interface Store {
  balance: number;
  ledger: LedgerEntry[];
  records: Map<string, CampaignRecord>;
  seq: number;
  ledgerSeq: number;
  timeScale: number;
  balanceListeners: Set<() => void>;
}

function fresh(): Store {
  return {
    balance: START_BALANCE,
    ledger: [],
    records: new Map(),
    seq: 0,
    ledgerSeq: 0,
    timeScale: 1,
    balanceListeners: new Set(),
  };
}

let store = fresh();

export function newRecord(campaign: Campaign, dataset: Dataset, finished: boolean): CampaignRecord {
  return {
    campaign,
    dataset,
    reveal: {
      all: finished,
      competitors: 0,
      triggers: new Set(),
      prospects: new Map(),
      drafts: 0,
    },
    run: { events: [], listeners: new Set(), errorListeners: new Set(), started: finished, finished, cancelled: false },
    draftStatus: new Map(),
    draftEdits: new Map(),
  };
}

export function nextCampaignId(preset: Preset): string {
  // Demo: every run starts from a full wallet, so a second run looks like the first.
  if (demo) {
    store.balance = DEMO_BALANCE;
    store.balanceListeners.forEach((fn) => fn());
  }
  store.seq += 1;
  return `cmp_${preset}_${String(store.seq).padStart(3, "0")}`;
}

export function addRecord(rec: CampaignRecord): void {
  store.records.set(rec.campaign.id, rec);
}

// Ids like cmp_creem_replay always resolve to a finished dataset. So do run ids like
// cmp_creem_001 after a page reload, which clears the in-browser store.
export function getRecord(id: string): CampaignRecord | undefined {
  const existing = store.records.get(id);
  if (existing) return existing;
  const m = /^cmp_(creem|keenable|verda)_(replay|\d+)$/.exec(id);
  if (!m) return undefined;
  const ds = DATASETS[m[1] as Preset];
  const rec = newRecord({ ...ds.campaign, id }, ds, true);
  store.records.set(id, rec);
  return rec;
}

export function getBalance(): number {
  return store.balance;
}

export function getLedger(): LedgerEntry[] {
  return [...store.ledger].reverse();
}

export function paymentBody(required: number): PaymentRequired {
  return {
    error: "payment_required",
    balance: store.balance,
    required,
    checkout_url: CHECKOUT_URL,
    packs: PACKS,
  };
}

function pushLedger(entry: Omit<LedgerEntry, "id" | "ts">): void {
  store.ledgerSeq += 1;
  store.ledger.push({ id: `led_${store.ledgerSeq}`, ts: new Date().toISOString(), ...entry });
  store.balanceListeners.forEach((fn) => fn());
}

export function canAfford(credits: number): boolean {
  return store.balance >= credits;
}

// Throws PaymentRequiredError when the balance cannot cover the action.
export function debit(action: string, campaignId: string | null, prospectId: string | null = null): number {
  const cost = priceOf(action);
  if (store.balance < cost) throw new PaymentRequiredError(paymentBody(cost));
  store.balance -= cost;
  pushLedger({ action, credits: -cost, kind: "debit", campaign_id: campaignId, prospect_id: prospectId });
  return cost;
}

export function refund(action: string, credits: number, campaignId: string | null, prospectId: string | null): void {
  store.balance += credits;
  pushLedger({ action, credits, kind: "refund", campaign_id: campaignId, prospect_id: prospectId });
}

export function topupCredits(packId: string): Pack | undefined {
  const pack = PACKS.find((p) => p.id === packId);
  if (!pack) return undefined;
  store.balance += pack.credits;
  pushLedger({ action: `topup_${pack.id}`, credits: pack.credits, kind: "topup", campaign_id: null, prospect_id: null });
  return pack;
}

export function onBalanceChange(fn: () => void): () => void {
  store.balanceListeners.add(fn);
  return () => store.balanceListeners.delete(fn);
}

export function nextEventId(rec: CampaignRecord): string {
  return `evt_${String(rec.run.events.length + 1).padStart(4, "0")}`;
}

// Test hook: 0 makes the simulated run finish almost instantly.
/** Demo run: about 5 s instead of 25 s, and enough credits that it never stops for a top-up. */
export const DEMO_TIME_SCALE = 0.2;
export const DEMO_BALANCE = 5000;
let demo = false;
export function startDemo(): void {
  demo = true;
  store.timeScale = DEMO_TIME_SCALE;
  // Run ids from the clock, so an id never repeats after a page reload.
  store.seq = Math.floor(Date.now() / 1000) % 1_000_000;
  store.balance = DEMO_BALANCE;
}

export function setTimeScale(scale: number): void {
  store.timeScale = scale;
}
export function getTimeScale(): number {
  return store.timeScale;
}

export function reset(): void {
  for (const rec of store.records.values()) {
    rec.run.cancelled = true;
    rec.run.listeners.clear();
    rec.run.wake?.();
  }
  const keep = { scale: store.timeScale, seq: store.seq, ledgerSeq: store.ledgerSeq };
  store = fresh();
  store.timeScale = keep.scale;
  store.seq = keep.seq; // ids never repeat after reset
  store.ledgerSeq = keep.ledgerSeq;
  if (demo) store.balance = DEMO_BALANCE;
}
