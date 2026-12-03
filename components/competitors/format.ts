import type { Trigger, TriggerType } from "@/lib/api/types";

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

function safe(fmt: Intl.DateTimeFormat, d: Date | string): string {
  const v = typeof d === "string" ? new Date(d) : d;
  return Number.isNaN(v.getTime()) ? "Unknown date" : fmt.format(v);
}

export function formatDate(d: Date | string) {
  return safe(dateFmt, d);
}

export function formatMonth(d: Date) {
  return safe(monthFmt, d);
}

/** The date a trigger took effect, or when the changed page was captured. */
export function triggerDate(t: Trigger): Date {
  return t.effective_date ? new Date(`${t.effective_date}T00:00:00Z`) : new Date(t.after_acquired_at ?? t.before_acquired_at ?? 0);
}

const shortFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function formatShort(d: Date | string) {
  return safe(shortFmt, d);
}

/** Host name of a URL, without www. Falls back to the input. */
export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export const TRIGGER_LABEL: Record<TriggerType, string> = {
  price_increase: "Price increase",
  limit_cut: "Limit cut",
  feature_removed: "Feature removed",
  terms_change: "Terms change",
  price_change: "Price change",
  tech_removed: "Technology removed",
  tech_installed: "Technology installed",
};
