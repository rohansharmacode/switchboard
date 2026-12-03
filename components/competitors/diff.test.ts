import { describe, expect, it } from "vitest";
import { diffWords } from "./diff";

describe("diffWords", () => {
  it("marks only the changed word", () => {
    const parts = diffWords("Pricing: 5% + 50c per transaction", "Pricing: 6% + 50c per transaction");
    expect(parts.filter((p) => p.kind === "del").map((p) => p.text)).toEqual(["5%"]);
    expect(parts.filter((p) => p.kind === "add").map((p) => p.text)).toEqual(["6%"]);
  });

  it("rebuilds both quotes exactly", () => {
    const a = "Payouts are released 14 days after the sale";
    const b = "Payouts are released 30 days after each sale";
    const parts = diffWords(a, b);
    expect(parts.filter((p) => p.kind !== "add").map((p) => p.text).join("")).toBe(a);
    expect(parts.filter((p) => p.kind !== "del").map((p) => p.text).join("")).toBe(b);
  });
});
