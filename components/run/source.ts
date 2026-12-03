import type { Source, Stage } from "@/lib/api/types";

export const SOURCE_LABEL: Record<Source, string> = {
  keenable: "Keenable",
  builtwith: "BuiltWith",
  creem: "CREEM",
  llm: "LLM",
  system: "System",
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
