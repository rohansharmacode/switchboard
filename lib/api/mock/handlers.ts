// Temporary stub so this branch compiles. mock-builder's version replaces it at merge.
import type { MockControls, SwitchboardApi } from "../api";

function notImplemented(): never {
  throw new Error("not implemented");
}

export const mockApi: SwitchboardApi = {
  createCampaign: notImplemented,
  estimate: notImplemented,
  getCampaign: notImplemented,
  getCompetitors: notImplemented,
  getProspects: notImplemented,
  getOutreach: notImplemented,
  approveDraft: notImplemented,
  rejectDraft: notImplemented,
  patchDraft: notImplemented,
  getWallet: notImplemented,
  topup: notImplemented,
  getPricing: notImplemented,
  subscribeRun: notImplemented,
};

export const mockControls: MockControls = {
  completeTopup: notImplemented,
  reset: notImplemented,
};
