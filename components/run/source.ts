import { Activity, Bot, CreditCard, Layers, Search, type LucideIcon } from "lucide-react";
import type { Source, Stage } from "@/lib/api/types";
import { copy } from "@/lib/copy";

export const SOURCE_LABEL: Record<Source, string> = {
  keenable: "Keenable",
  builtwith: "BuiltWith",
  creem: "CREEM",
  llm: "LLM",
  system: "System",
};

export const SOURCE_ICON: Record<Source, LucideIcon> = {
  keenable: Search,
  builtwith: Layers,
  creem: CreditCard,
  llm: Bot,
  system: Activity,
};

/** Static class names so Tailwind picks them up. One neutral scheme: the icon tells sources apart, not colour. */
export const SOURCE_TEXT: Record<Source, string> = {
  keenable: "text-ink-2",
  builtwith: "text-ink-2",
  creem: "text-ink-2",
  llm: "text-ink-2",
  system: "text-ink-2",
};

export const SOURCE_BG: Record<Source, string> = {
  keenable: "bg-ink-3",
  builtwith: "bg-ink-3",
  creem: "bg-ink-3",
  llm: "bg-ink-3",
  system: "bg-ink-3",
};

/** Pale tint behind a source pill or icon tile. */
export const SOURCE_TINT: Record<Source, string> = {
  keenable: "bg-paper-2",
  builtwith: "bg-paper-2",
  creem: "bg-paper-2",
  llm: "bg-paper-2",
  system: "bg-paper-2",
};

export const SOURCE_BORDER: Record<Source, string> = {
  keenable: "border-rule-soft",
  builtwith: "border-rule-soft",
  creem: "border-rule-soft",
  llm: "border-rule-soft",
  system: "border-rule-soft",
};

export const STAGE_ORDER: Stage[] = [
  "competitors",
  "triggers",
  "prospects",
  "evidence",
  "offers",
  "outreach",
  "pipeline",
  "done",
];

export const STAGE_LABEL: Record<Stage, string> = {
  competitors: "Find competitors",
  triggers: "Detect switch triggers",
  prospects: "Find prospects",
  evidence: "Collect evidence",
  offers: "Prepare offers",
  outreach: "Draft outreach",
  pipeline: "Pipeline",
  done: "Done",
};

/** The six steps on the progress rail. Offers and pipeline fold into outreach. */
export type RailStage = keyof typeof copy.run.stages;
export const RAIL: RailStage[] = ["competitors", "triggers", "prospects", "evidence", "outreach", "done"];
export const RAIL_OF: Record<Stage, RailStage> = {
  competitors: "competitors",
  triggers: "triggers",
  prospects: "prospects",
  evidence: "evidence",
  offers: "outreach",
  outreach: "outreach",
  pipeline: "outreach",
  done: "done",
};
