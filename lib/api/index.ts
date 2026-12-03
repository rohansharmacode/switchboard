// The single entry point for API access. Components use lib/api/queries.ts, not this file.
import type { MockControls, SwitchboardApi } from "./api";
import { liveApi } from "./client";
import { mockApi, mockControls as mockControlsImpl } from "./mock/handlers";
import { startDemo } from "./mock/state";

export type ApiMode = "mock" | "live";

const DEMO_KEY = "sb-demo";

/**
 * Demo mode: the in-browser Replay, with a run that takes about 5 seconds and enough
 * credits that it never pauses. Turned on with ?demo=1, off with ?demo=0, and kept for the tab.
 */
function detectDemo(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const flag = new URLSearchParams(window.location.search).get("demo");
    if (flag === "1") window.sessionStorage.setItem(DEMO_KEY, "1");
    if (flag === "0") window.sessionStorage.removeItem(DEMO_KEY);
    return window.sessionStorage.getItem(DEMO_KEY) === "1";
  } catch {
    return false;
  }
}

export const demoMode: boolean = detectDemo();
if (demoMode) startDemo();

export const apiMode: ApiMode = !demoMode && process.env.NEXT_PUBLIC_API_MODE === "live" ? "live" : "mock";

export const api: SwitchboardApi = apiMode === "live" ? liveApi : mockApi;

// Mock mode only: simulates the CREEM test checkout being paid. Undefined in live mode.
export const mockControls: MockControls | undefined =
  apiMode === "mock" ? mockControlsImpl : undefined;
