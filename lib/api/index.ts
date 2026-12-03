// The single entry point for API access. Components use lib/api/queries.ts, not this file.
import type { MockControls, SwitchboardApi } from "./api";
import { liveApi } from "./client";
import { mockApi, mockControls as mockControlsImpl } from "./mock/handlers";

export type ApiMode = "mock" | "live";

export const apiMode: ApiMode = process.env.NEXT_PUBLIC_API_MODE === "live" ? "live" : "mock";

export const api: SwitchboardApi = apiMode === "live" ? liveApi : mockApi;

// Mock mode only: simulates the CREEM test checkout being paid. Undefined in live mode.
export const mockControls: MockControls | undefined =
  apiMode === "mock" ? mockControlsImpl : undefined;
