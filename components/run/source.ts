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

/** Static class names so Tailwind picks them up. */
export const SOURCE_TEXT: Record<Source, string> = {
  keenable: "text-keenable",
  builtwith: "text-builtwith",
  creem: "text-creem",
  llm: "text-llm",
  system: "text-system",
};

export const SOURCE_BG: Record<Source, string> = {
  keenable: "bg-keenable",
  builtwith: "bg-builtwith",
  creem: "bg-creem",
  llm: "bg-llm",
  system: "bg-system",
};

/** Pale tint behind a source pill or icon tile. */
export const SOURCE_TINT: Record<Source, string> = {
  keenable: "bg-keenable-bg",
  builtwith: "bg-builtwith-bg",
  creem: "bg-creem-bg",
  llm: "bg-llm-bg",
  system: "bg-system-bg",
};

export const SOURCE_BORDER: Record<Source, string> = {
  keenable: "border-keenable",
  builtwith: "border-builtwith",
  creem: "border-creem",
  llm: "border-llm",
  system: "border-system",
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
