import type { Competitor, Trigger } from "@/lib/api/types";
import { triggerDate } from "@/components/competitors/format";

export type WindowStatus = "act_now" | "open" | "closing";

export type SwitchWindow = {
  trigger: Trigger;
  date: Date;
  /** True when the date is the effective date the API returned, false when it is the capture date. */
  effective: boolean;
  /** Whole days from today to the date. Positive means the change is still ahead. */
  days: number;
  status: WindowStatus;
};

const DAY = 86_400_000;
/** UI rule, not data: a change ahead of today or up to 30 days old is the time to act. */
export const ACT_NOW_DAYS = 30;
/** UI rule, not data: after 120 days most customers have settled. */
export const OPEN_DAYS = 120;

function startOfDayUtc(d: Date) {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function windowStatus(days: number): WindowStatus {
  if (days >= -ACT_NOW_DAYS) return "act_now";
  if (days >= -OPEN_DAYS) return "open";
  return "closing";
}

/** Window for one trigger, from the dates the API returned. */
export function windowFor(trigger: Trigger, now: Date): SwitchWindow {
  const date = triggerDate(trigger);
  const days = Math.round((startOfDayUtc(date) - startOfDayUtc(now)) / DAY);
  return { trigger, date, effective: !!trigger.effective_date, days, status: windowStatus(days) };
}

/** Triggers newest first. */
export function newestFirst(triggers: Trigger[]) {
  return [...triggers].sort((a, b) => triggerDate(b).getTime() - triggerDate(a).getTime());
}

/** The window of a competitor's most recent change, or null when there is no dated change. */
export function latestWindow(competitor: Competitor, now: Date): SwitchWindow | null {
  if (!competitor.history_available || competitor.triggers.length === 0) return null;
  return windowFor(newestFirst(competitor.triggers)[0], now);
}

/** Does a prospect's competitor_used value point at this competitor? */
export function usesCompetitor(competitorUsed: string, competitor: Competitor) {
  const clean = (s: string) => s.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
  const v = clean(competitorUsed);
  return v === clean(competitor.domain) || v === competitor.name.toLowerCase();
}
