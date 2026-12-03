import { describe, expect, it } from "vitest";
import { adaptCampaign, adaptRunEvent } from "../adapter";
import { Campaign, RunEvent } from "../types";

const base = {
  id: "e1",
  ts: "2026-12-03T10:00:00Z",
  stage: "triggers",
  step: "llm_step",
  message: "Trigger found",
  source: "llm",
  credits_delta: -1,
  counters: { keenable_calls: 1, builtwith_lookups: 0, credits_spent: 3 },
};

describe("Verda LLM fields", () => {
  it("parses events without llm data, as before", () => {
    const e = RunEvent.parse(adaptRunEvent(base));
    expect(e.llm).toBeUndefined();
    expect(e.counters.llm_calls).toBeUndefined();
  });

  it("folds the backend proposal shape into model, latency, tokens and cost", () => {
    const raw = {
      ...base,
      llm: { provider: "verda", model: "deepseek-4-1-flash-1017", region: "DE", latency_ms: 2140, input_tokens: 5890, output_tokens: 742, cost_usd: "0.000664" },
      counters: { ...base.counters, llm_calls: 1, llm_cost_usd: "0.000664" },
    };
    const e = RunEvent.parse(adaptRunEvent(raw));
    expect(e.llm).toEqual({ model: "deepseek-4-1-flash-1017", latency_ms: 2140, tokens: 6632, cost_usd: 0.000664 });
    expect(e.counters.llm_cost_usd).toBe(0.000664);
  });

  it("keeps campaigns without llm cost valid and parses a string cost", () => {
    const roi = { credits_spent: 10, qualified_leads: 2, cost_per_qualified_lead: 5, offers_sent: 0, pipeline_value: null, pipeline_value_is_estimate: true };
    expect(Campaign.parse(adaptCampaign({ id: "c", product_name: "X", status: "done", roi })).roi?.llm_cost_usd).toBeUndefined();
    const c = Campaign.parse(adaptCampaign({ id: "c", product_name: "X", status: "done", roi: { ...roi, llm_calls: 3, llm_cost_usd: "0.0021" } }));
    expect(c.roi?.llm_cost_usd).toBe(0.0021);
  });
});
