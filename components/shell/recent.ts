"use client";

import { useSyncExternalStore } from "react";
import { REPLAY_ID } from "@/components/start/presets";

/** Recently visited pages, kept in localStorage like a console's history. */
export type RecentEntry = { href: string; label: string; campaignId?: string };

const KEY = "sb:recent";
const MAX = 6;
const listeners = new Set<() => void>();
let cache: RecentEntry[] | null = null;
const EMPTY: RecentEntry[] = [];

function read(): RecentEntry[] {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as RecentEntry[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

export function recordVisit(entry: RecentEntry) {
  const list = read();
  if (list[0]?.href === entry.href && list[0]?.label === entry.label) return;
  cache = [entry, ...list.filter((e) => e.href !== entry.href)].slice(0, MAX);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Storage full or blocked: keep the in-memory list.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useRecent(): RecentEntry[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** Campaign ids seen in this browser, newest first, always ending with the replay campaign. */
export function useKnownCampaignIds(): string[] {
  const recent = useRecent();
  const ids: string[] = [];
  for (const e of recent) if (e.campaignId && !ids.includes(e.campaignId)) ids.push(e.campaignId);
  if (!ids.includes(REPLAY_ID)) ids.push(REPLAY_ID);
  return ids;
}

/** The campaign the console widgets read: the last one opened, else the replay. */
export function useOpenCampaignId(): string {
  return useKnownCampaignIds()[0];
}
