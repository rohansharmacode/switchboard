import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { draftOutreach, extractTrigger, rankCompetitors } from "../tasks";
import { fakeClient, message, toolUse } from "./fake";

const BEFORE = "Billing: 0.5% of recurring volume. Support by email.";
const AFTER = "Billing: 0.7% of recurring volume. Support by email.";
const URL = "https://stripe.com/billing/pricing";

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("LLM_MODEL", "");
  vi.stubEnv("LLM_FALLBACK_MODEL", "");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const trigger = (before_quote: string, after_quote: string) =>
  message([
    toolUse("report_trigger", {
      found: true,
      type: "price_increase",
      magnitude_text: "Billing fee up from 0.5% to 0.7% (+40%)",
      before_quote,
      after_quote,
    }),
  ]);

describe("extractTrigger", () => {
  it("returns the trigger when both quotes are verbatim", async () => {
    const fake = fakeClient([
      trigger("Billing: 0.5% of recurring volume", "Billing: 0.7% of recurring volume"),
    ]);
    const res = await extractTrigger(BEFORE, AFTER, URL, fake.client);
    expect(res.data).toEqual({
      type: "price_increase",
      magnitude_text: "Billing fee up from 0.5% to 0.7% (+40%)",
      before_quote: "Billing: 0.5% of recurring volume",
      after_quote: "Billing: 0.7% of recurring volume",
      source_url: URL,
    });
  });

  it("drops the trigger when a quote is not in the snapshot", async () => {
    const fake = fakeClient([trigger("Billing: 0.5% of recurring volume", "Billing is now 0.7%")]);
    const res = await extractTrigger(BEFORE, AFTER, URL, fake.client);
    expect(res.data).toBeNull();
    expect(res.meta.provider).toBe("verda");
  });

  it("drops the trigger when the before quote comes from the after page", async () => {
    const fake = fakeClient([
      trigger("Billing: 0.7% of recurring volume", "Billing: 0.7% of recurring volume"),
    ]);
    expect((await extractTrigger(BEFORE, AFTER, URL, fake.client)).data).toBeNull();
  });

  it("returns null when the model finds no trigger", async () => {
    const fake = fakeClient([message([toolUse("report_trigger", { found: false })])]);
    expect((await extractTrigger(BEFORE, AFTER, URL, fake.client)).data).toBeNull();
  });
});

describe("rankCompetitors", () => {
  it("keeps only given candidates, in model order, without duplicates", async () => {
    const fake = fakeClient([
      message([
        toolUse("rank_competitors", {
          competitors: [
            { name: "Paddle", domain: "https://www.paddle.com/", reason: "Merchant of record" },
            { name: "Invented", domain: "invented.io", reason: "Made up" },
            { name: "Stripe", domain: "stripe.com", reason: "Payments and billing" },
            { name: "Paddle", domain: "paddle.com", reason: "Again" },
          ],
        }),
      ]),
    ]);
    const res = await rankCompetitors(
      "Creem: payments for SaaS",
      [
        { name: "Stripe", domain: "stripe.com" },
        { name: "Paddle", domain: "paddle.com" },
      ],
      fake.client,
    );
    expect(res.data).toEqual([
      { name: "Paddle", domain: "paddle.com", reason: "Merchant of record" },
      { name: "Stripe", domain: "stripe.com", reason: "Payments and billing" },
    ]);
  });
});

describe("draftOutreach", () => {
  const prospect = { company: "Acme", domain: "acme.io" };
  const trg = { type: "price_increase" as const, magnitude_text: "Billing fee up 40%" };
  const evidence = { url: "https://news.ycombinator.com/item?id=1" };

  it("retries when the body has no opt-out line, then returns the draft", async () => {
    const fake = fakeClient([
      message([toolUse("write_draft", { subject: "Hi", body: `See ${evidence.url}` })]),
      message([
        toolUse("write_draft", {
          subject: "Stripe Billing fees",
          body: `See ${evidence.url}\nNot relevant? Reply opt out and we will not contact you again.`,
        }),
      ]),
    ]);
    const res = await draftOutreach(prospect, trg, evidence, "email", fake.client);
    expect(fake.calls).toHaveLength(2);
    expect(res.data.channel).toBe("email");
    expect(res.data.body).toContain(evidence.url);
  });

  it("throws when the body never links the evidence", async () => {
    const bad = message([toolUse("write_draft", { subject: "Hi", body: "Reply opt out to stop." })]);
    const fake = fakeClient([bad, bad]);
    await expect(draftOutreach(prospect, trg, evidence, "email", fake.client)).rejects.toMatchObject({
      code: "bad_tool_output",
    });
  });
});
