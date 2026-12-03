"use client";
// Packs come from the wallet query. PaymentHost also remembers the latest 402 body list here as a fallback.
import { useSyncExternalStore } from "react";
import { useWallet } from "@/lib/api/queries";
import type { Pack } from "@/lib/api/types";

let known: Pack[] = [];
const listeners = new Set<() => void>();

export function rememberPacks(packs: Pack[]) {
  if (packs.length === 0 || JSON.stringify(packs) === JSON.stringify(known)) return;
  known = packs;
  listeners.forEach((l) => l());
}

export function useKnownPacks(): Pack[] {
  const walletPacks = useWallet().data?.packs;
  const remembered = useRemembered();
  return walletPacks && walletPacks.length > 0 ? walletPacks : remembered;
}

function useRemembered(): Pack[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => known,
    () => known,
  );
}
