// Pure derivations for the console home. Every value is a count, a grouping, or
// a day count from dates the API returned. Nothing is projected or invented.
import type { Competitor, Prospect, Trigger, TriggerType } from "@/lib/api/types";

import { ACT_NOW_DAYS, OPEN_DAYS } from "@/components/competitors/window";

/** Same window rule as the competitor tabs, so both screens agree. */
export { ACT_NOW_DAYS };
export const WINDOW_DAYS = OPEN_DAYS;

export type WindowStatus = "act_now" | "open" | "closing" | "none";

const DAY = 86_400_000;

/** The date a trigger counts from: its effective date, else the after capture. */
export function triggerDate(t: Trigger): number {
  return t.effective_date ? Date.parse(`${t.effective_date}T00:00:00Z`) : Date.parse(t.after_acquired_at ?? t.before_acquired_at ?? "1970-01-01T00:00:00Z");
}

/** Whole days from the trigger date to now. Negative when the change is not live yet. */
export function daysSince(t: Trigger, now: number): number {
  const today = Math.floor(now / DAY) * DAY;
  return Math.round((today - triggerDate(t)) / DAY);
}

export function windowFor(days: number): Exclude<WindowStatus, "none"> {
  if (days <= ACT_NOW_DAYS) return "act_now";
  if (days <= WINDOW_DAYS) return "open";
  return "closing";
}

const TYPE_RANK: Record<TriggerType, number> = { price_increase: 0, price_change: 0, limit_cut: 1, feature_removed: 2, tech_removed: 2, tech_installed: 2, terms_change: 3 };

/** The change to lead with: price first, then limits, features, terms; newest on a tie. */
export function biggestChange(triggers: Trigger[]): Trigger | undefined {
  return [...triggers].sort(
    (a, b) => TYPE_RANK[a.type] - TYPE_RANK[b.type] || triggerDate(b) - triggerDate(a),
  )[0];
}

/** The most recent trigger decides the window. */
export function latestTrigger(triggers: Trigger[]): Trigger | undefined {
  return [...triggers].sort((a, b) => triggerDate(b) - triggerDate(a))[0];
}

export function isQualified(p: Prospect): boolean {
  return p.status === "qualified" || p.status === "offered" || p.status === "won";
}

/** Prospects worth taking now: qualified or already offered, not yet won. */
export function isToTake(p: Prospect): boolean {
  return p.status === "qualified" || p.status === "offered";
}

export type CompetitorSummary = {
  competitor: Competitor;
  change?: Trigger;
  latest?: Trigger;
  days?: number;
  status: WindowStatus;
  customers: Prospect[];
  qualified: number;
};

const STATUS_RANK: Record<WindowStatus, number> = { act_now: 0, open: 1, closing: 2, none: 3 };

/** One summary per competitor, most urgent window first. */
export function summarize(competitors: Competitor[], prospects: Prospect[], now: number): CompetitorSummary[] {
  return competitors
    .map((competitor) => {
      const latest = latestTrigger(competitor.triggers);
      const days = latest ? daysSince(latest, now) : undefined;
      const customers = prospects
        .filter((p) => p.competitor_used === competitor.domain)
        .sort((a, b) => b.intent_score - a.intent_score);
      return {
        competitor,
        change: biggestChange(competitor.triggers),
        latest,
        days,
        status: days === undefined ? ("none" as const) : windowFor(days),
        customers,
        qualified: customers.filter(isQualified).length,
      };
    })
    .sort(
      (a, b) =>
        STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
        (a.days ?? Infinity) - (b.days ?? Infinity) ||
        b.customers.length - a.customers.length,
    );
}

export function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}
