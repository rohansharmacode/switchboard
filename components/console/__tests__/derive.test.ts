import { describe, expect, it } from "vitest";
import type { Competitor, Prospect, Trigger } from "@/lib/api/types";
import { biggestChange, daysSince, summarize, windowFor } from "../derive";

const NOW = Date.parse("2026-12-03T15:00:00Z");

const trig = (id: string, type: Trigger["type"], effective: string | null, after = "2026-01-01T00:00:00Z"): Trigger => ({
  id,
  type,
  magnitude_text: id,
  effective_date: effective,
  before_quote: "a",
  after_quote: "b",
  before_acquired_at: "2025-12-01T00:00:00Z",
  after_acquired_at: after,
  source_url: "https://example.com",
});

const comp = (name: string, triggers: Trigger[]): Competitor => ({
  name,
  domain: `${name}.com`,
  pricing_summary: "",
  triggers,
  history_available: true,
});

const pro = (domain: string, score: number, status: Prospect["status"]): Prospect => ({
  id: `${domain}-${score}`,
  company: "Co",
  domain: "co.example.com",
  competitor_used: domain,
  tech: [],
  intent_score: score,
  evidence: [],
  status,
  credits_refunded: 0,
});

describe("console window rules", () => {
  it("counts days from the effective date, else the after capture", () => {
    expect(daysSince(trig("t", "price_increase", "2026-10-15"), NOW)).toBe(49);
    expect(daysSince(trig("t", "price_increase", null, "2026-12-01T09:00:00Z"), NOW)).toBe(2);
    expect(daysSince(trig("t", "price_increase", "2026-12-10"), NOW)).toBe(-7);
  });

  it("maps days to a window", () => {
    expect(windowFor(-3)).toBe("act_now");
    expect(windowFor(30)).toBe("act_now");
    expect(windowFor(31)).toBe("open");
    expect(windowFor(61)).toBe("open");
    expect(windowFor(121)).toBe("closing");
  });

  it("leads with a price change over newer terms changes", () => {
    const t = biggestChange([trig("terms", "terms_change", "2026-11-01", "2026-11-02T00:00:00Z"), trig("price", "price_increase", "2026-09-01")]);
    expect(t?.id).toBe("price");
  });

  it("sorts competitors by urgency and groups their customers", () => {
    const s = summarize(
      [comp("old", [trig("o", "price_increase", "2026-06-01")]), comp("none", []), comp("fresh", [trig("f", "limit_cut", "2026-11-20")])],
      [pro("fresh.com", 40, "new"), pro("fresh.com", 90, "qualified"), pro("old.com", 70, "unqualified")],
      NOW,
    );
    expect(s.map((x) => x.competitor.name)).toEqual(["fresh", "old", "none"]);
    expect(s[0].status).toBe("act_now");
    expect(s[0].customers.map((p) => p.intent_score)).toEqual([90, 40]);
    expect(s[0].qualified).toBe(1);
    expect(s[2].status).toBe("none");
  });
});
