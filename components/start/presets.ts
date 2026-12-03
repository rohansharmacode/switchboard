import type { Preset } from "@/lib/api/types";

/** Product URL sent for each preset. The backend resolves the rest. */
export const PRESET_URLS: Record<Preset, string> = {
  creem: "https://creem.io",
  keenable: "https://keenable.ai",
  verda: "https://verda.com",
};

export const PRESET_ORDER: Preset[] = ["creem", "keenable", "verda"];

/** The stored demo run. Always flagged replay by the backend. */
export const REPLAY_ID = "cmp_creem_replay";
