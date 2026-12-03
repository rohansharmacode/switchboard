// The one interface that both the live client and the mock implement.
// Owner: lead. Change docs/API_CONTRACT.md first, then this file.
import type {
  Campaign,
  Competitor,
  CreateCampaignInput,
  Draft,
  DraftPatch,
  Estimate,
  PriceItem,
  Prospect,
  RunEvent,
  TopupResponse,
  Wallet,
} from "./types";

export type ProspectFilters = { competitor?: string; min_score?: number };

export type Unsubscribe = () => void;

export interface RunStreamHandlers {
  onEvent: (event: RunEvent) => void;
  onError?: (error: unknown) => void;
  onOpen?: () => void;
}

export interface SwitchboardApi {
  createCampaign(input: CreateCampaignInput): Promise<Campaign>;
  // Campaigns of the web wallet, newest first.
  listCampaigns(): Promise<Campaign[]>;
  // Starts a new campaign with the same inputs as a finished or failed one.
  rerunCampaign(id: string): Promise<Campaign>;
  estimate(input: CreateCampaignInput): Promise<Estimate>;
  getCampaign(id: string): Promise<Campaign>;
  getCompetitors(campaignId: string): Promise<Competitor[]>;
  getProspects(campaignId: string, filters?: ProspectFilters): Promise<Prospect[]>;
  getOutreach(campaignId: string): Promise<Draft[]>;
  approveDraft(draftId: string): Promise<Draft>;
  rejectDraft(draftId: string): Promise<Draft>;
  patchDraft(draftId: string, patch: DraftPatch): Promise<Draft>;
  getWallet(): Promise<Wallet>;
  topup(packId: string): Promise<TopupResponse>;
  getPricing(): Promise<PriceItem[]>;
  // Opens the run stream. lastEventId resumes after a reconnect.
  subscribeRun(campaignId: string, handlers: RunStreamHandlers, lastEventId?: string): Unsubscribe;
}

// Mock mode only: simulates the CREEM test checkout being paid.
export interface MockControls {
  completeTopup(packId: string): Promise<void>;
  reset(): void;
}
