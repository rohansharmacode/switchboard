"use client";
// Packs only arrive inside a 402 body (API_CONTRACT Q5). PaymentHost remembers the latest list here
// so the wallet screen can offer the same packs. Empty until a 402 has happened.
import { useSyncExternalStore } from "react";
import type { Pack } from "@/lib/api/types";

let known: Pack[] = [];
const listeners = new Set<() => void>();

export function rememberPacks(packs: Pack[]) {
  if (packs.length === 0 || JSON.stringify(packs) === JSON.stringify(known)) return;
  known = packs;
  listeners.forEach((l) => l());
}

export function useKnownPacks(): Pack[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => known,
    () => known,
  );
}
