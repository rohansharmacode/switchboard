import { describe, expect, it } from "vitest";
import { windowFor, windowStatus } from "./window";
import type { Trigger } from "@/lib/api/types";

const base: Trigger = {
  id: "t",
  type: "price_increase",
  magnitude_text: "+40%",
  effective_date: "2026-12-13",
  before_quote: "a",
  after_quote: "b",
  before_acquired_at: "2026-08-01T00:00:00Z",
  after_acquired_at: "2026-11-01T00:00:00Z",
  source_url: "https://x.example.com",
};

describe("switch window", () => {
  it("counts days to an effective date ahead", () => {
    const w = windowFor(base, new Date("2026-12-03T15:00:00Z"));
    expect(w.days).toBe(10);
    expect(w.effective).toBe(true);
    expect(w.status).toBe("act_now");
  });
  it("falls back to the capture date", () => {
    const w = windowFor({ ...base, effective_date: null }, new Date("2026-12-03T00:00:00Z"));
    expect(w.days).toBe(-32);
    expect(w.effective).toBe(false);
    expect(w.status).toBe("open");
  });
  it("closes after 120 days", () => {
    expect(windowStatus(-30)).toBe("act_now");
    expect(windowStatus(-31)).toBe("open");
    expect(windowStatus(-121)).toBe("closing");
  });
});
