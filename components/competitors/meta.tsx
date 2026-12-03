import type { ReactNode } from "react";
import { CircleMinus, FileText, Scissors, TrendingUp, type LucideIcon } from "lucide-react";
import type { TriggerType } from "@/lib/api/types";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";

type Meta = { icon: LucideIcon; text: string; soft: string; solid: string; ring: string; dot: string };

/** One colour and icon per trigger type, from the source tokens. */
export const TRIGGER_META: Record<TriggerType, Meta> = {
  price_increase: {
    icon: TrendingUp,
    text: "text-creem",
    soft: "border-creem/30 bg-creem-bg text-creem",
    solid: "border-creem bg-creem text-white",
    ring: "ring-creem/20",
    dot: "bg-creem",
  },
  price_change: {
    icon: TrendingUp,
    text: "text-creem",
    soft: "border-creem/30 bg-creem-bg text-creem",
    solid: "border-creem bg-creem text-white",
    ring: "ring-creem/20",
    dot: "bg-creem",
  },
  limit_cut: {
    icon: Scissors,
    text: "text-builtwith",
    soft: "border-builtwith/30 bg-builtwith-bg text-builtwith",
    solid: "border-builtwith bg-builtwith text-white",
    ring: "ring-builtwith/20",
    dot: "bg-builtwith",
  },
  feature_removed: {
    icon: CircleMinus,
    text: "text-[#b91c1c]",
    soft: "border-bad/30 bg-bad-bg text-[#b91c1c]",
    solid: "border-bad bg-bad text-white",
    ring: "ring-bad/20",
    dot: "bg-bad",
  },
  tech_removed: {
    icon: CircleMinus,
    text: "text-[#b91c1c]",
    soft: "border-bad/30 bg-bad-bg text-[#b91c1c]",
    solid: "border-bad bg-bad text-white",
    ring: "ring-bad/20",
    dot: "bg-bad",
  },
  tech_installed: {
    icon: FileText,
    text: "text-accent",
    soft: "border-accent/30 bg-accent-soft text-accent",
    solid: "border-accent bg-accent text-white",
    ring: "ring-accent/20",
    dot: "bg-accent",
  },
  terms_change: {
    icon: FileText,
    text: "text-accent",
    soft: "border-accent/30 bg-accent-soft text-accent",
    solid: "border-accent bg-accent text-white",
    ring: "ring-accent/20",
    dot: "bg-accent",
  },
};

export const TRIGGER_ORDER: TriggerType[] = ["price_increase", "price_change", "limit_cut", "feature_removed", "tech_removed", "tech_installed", "terms_change"];

export function TriggerPill({ type, count, className }: { type: TriggerType; count?: number; className?: string }) {
  const m = TRIGGER_META[type];
  const Icon = m.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-label font-medium leading-none whitespace-nowrap",
        m.soft,
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      <span>{copy.competitors.triggerTypes[type]}</span>
      {count !== undefined && <span className="num font-mono">{count}</span>}
    </span>
  );
}

export function initialsOf(name: string) {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
}

/** Favicon placeholder: the first letters of a name in a hairline tile. */
export function Initials({ name, size = "md", className }: { name: string; size?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-box border border-rule-soft bg-paper-3 font-mono font-semibold text-ink-2",
        size === "sm" && "size-7 text-[0.6875rem]",
        size === "md" && "size-9 text-label",
        size === "lg" && "size-11 text-small",
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-grid h-6 min-w-6 place-items-center rounded-[5px] border border-b-2 border-rule bg-paper px-1.5 font-mono text-[0.6875rem] font-medium text-ink-2">
      {children}
    </kbd>
  );
}
