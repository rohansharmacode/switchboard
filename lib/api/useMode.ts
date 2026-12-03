"use client";

import { useSyncExternalStore } from "react";
import { apiMode, demoMode, type ApiMode } from "./index";

const subscribe = () => () => {};
const buildMode: ApiMode = process.env.NEXT_PUBLIC_API_MODE === "live" ? "live" : "mock";

/** The API mode, read so that server HTML and the first client render agree. */
export function useApiMode(): ApiMode {
  return useSyncExternalStore(subscribe, () => apiMode, () => buildMode);
}

/** True in the 5 second demo (?demo=1). False on the server and in the first client render. */
export function useDemoMode(): boolean {
  return useSyncExternalStore(subscribe, () => demoMode, () => false);
}
