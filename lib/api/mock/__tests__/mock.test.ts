import { beforeEach, describe, expect, it } from "vitest";
import { PaymentRequiredError } from "../../errors";
import { Campaign, Competitor, Draft, PriceList, Prospect, RunEvent, Wallet } from "../../types";
import { creemDataset } from "../fixtures/creem";
import { keenableDataset } from "../fixtures/keenable";
import { verdaDataset } from "../fixtures/verda";
import { mockApi, mockControls, pickPreset } from "../handlers";
import { debit, setTimeScale } from "../state";

const datasets = [creemDataset, keenableDataset, verdaDataset];

describe("fixtures", () => {
  for (const ds of datasets) {
    it(`${ds.preset} parses with the Zod schemas and meets the shape rules`, () => {
      expect(Campaign.parse(ds.campaign).replay).toBe(true);
      ds.competitors.forEach((c) => Competitor.parse(c));
      ds.prospects.forEach((p) => Prospect.parse(p));
      ds.drafts.forEach((d) => Draft.parse(d));
      expect(ds.competitors.length).toBeGreaterThanOrEqual(3);
      expect(ds.competitors.length).toBeLessThanOrEqual(4);
      expect(ds.competitors.flatMap((c) => c.triggers).length).toBeGreaterThanOrEqual(2);
      expect(ds.competitors.some((c) => !c.history_available)).toBe(true);
      expect(ds.competitors[0].triggers[0].type).toBe("price_increase");
      expect(ds.prospects.length).toBeGreaterThanOrEqual(10);
      expect(ds.prospects.length).toBeLessThanOrEqual(14);
      const unq = ds.prospects.filter((p) => p.status === "unqualified");
      expect(unq.length).toBe(2);
      unq.forEach((p) => expect(p.credits_refunded).toBeGreaterThan(0));
      ds.prospects.forEach((p) => {
        expect(p.evidence.length).toBeGreaterThanOrEqual(2);
        expect(p.evidence.length).toBeLessThanOrEqual(4);
      });
      expect(ds.drafts.length).toBeGreaterThanOrEqual(4);
      expect(ds.drafts.length).toBeLessThanOrEqual(6);
      expect(ds.drafts.some((d) => Object.values(d.checks).includes(false))).toBe(true);
    });
  }
});

describe("mock api", () => {
  beforeEach(() => {
    mockControls.reset();
    setTimeScale(0);
  });

  it("picks the preset from input or url", () => {
    expect(pickPreset({ product_url: "https://keenable.ai" })).toBe("keenable");
    expect(pickPreset({ product_url: "https://verda.com" })).toBe("verda");
    expect(pickPreset({ product_url: "https://x.io", preset: "verda" })).toBe("verda");
    expect(pickPreset({ product_url: "https://creem.io" })).toBe("creem");
  });

  it("serves pricing, packs and an estimate range", async () => {
    const prices = PriceList.parse(await mockApi.getPricing());
    expect(prices.find((p) => p.action === "qualify_prospect")?.credits).toBe(5);
    const est = await mockApi.estimate({ product_url: "https://creem.io" });
    expect(est.credits_min).toBeLessThan(est.credits_max);
    const w = Wallet.parse(await mockApi.getWallet());
    expect(w.balance).toBe(120);
    expect((await mockApi.topup("pack_500")).checkout_url).toBe("/mock-checkout?pack=pack_500");
  });

  it("throws PaymentRequiredError on a debit beyond balance", () => {
    expect(() => {
      for (let i = 0; i < 100; i++) debit("qualify_prospect", null);
    }).toThrow(PaymentRequiredError);
  });

  it("runs, pauses once on 402, resumes after top-up, never repeats events", async () => {
    const c = await mockApi.createCampaign({ product_url: "https://creem.io" });
    const events: RunEvent[] = [];
    let topped = false;
    await new Promise<void>((resolve) => {
      mockApi.subscribeRun(c.id, {
        onEvent: (e) => {
          events.push(e);
          if (e.step === "payment_required" && !topped) {
            topped = true;
            expect(e.payment?.checkout_url).toBe("/mock-checkout");
            expect(e.payment?.packs).toHaveLength(2);
            void mockControls.completeTopup("pack_500");
          }
          if (e.stage === "done") resolve();
        },
      });
    });
    expect(events.filter((e) => e.step === "payment_required")).toHaveLength(1);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    const spent = events.map((e) => e.counters.credits_spent);
    expect(spent).toEqual([...spent].sort((a, b) => a - b));
    const refunds = events.filter((e) => e.credits_delta > 0);
    expect(refunds).toHaveLength(2);
    refunds.forEach((e) => expect(e.source).toBe("system"));
    expect(events.some((e) => e.message.includes("PRICE INCREASE"))).toBe(true);
    events.forEach((e) => RunEvent.parse(e));

    const done = await mockApi.getCampaign(c.id);
    expect(done.status).toBe("done");
    expect(done.replay).toBe(true);
    expect(done.roi?.qualified_leads).toBe(10);
    const wallet = await mockApi.getWallet();
    expect(wallet.ledger.some((l) => l.kind === "refund")).toBe(true);
    expect(wallet.ledger.some((l) => l.kind === "topup")).toBe(true);
    expect((await mockApi.getProspects(c.id)).length).toBe(12);

    // Resume: only events after the last seen id.
    const mid = events[10].id;
    const replayed: RunEvent[] = [];
    await new Promise<void>((resolve) => {
      mockApi.subscribeRun(c.id, { onEvent: (e) => replayed.push(e), onOpen: () => setTimeout(resolve, 5) }, mid);
    });
    expect(replayed.map((e) => e.id)).toEqual(events.slice(11).map((e) => e.id));
  });

  it("approves, rejects and patches drafts, and reruns checks", async () => {
    const drafts = await mockApi.getOutreach("cmp_creem_replay");
    const other = await mockApi.createCampaign({ product_url: "https://creem.io" });
    expect(drafts.length).toBeGreaterThanOrEqual(4);
    expect((await mockApi.approveDraft(drafts[0].id)).status).toBe("approved");
    expect((await mockApi.getOutreach(other.id)).every((d) => d.status === "pending")).toBe(true);
    expect((await mockApi.rejectDraft(drafts[1].id)).status).toBe("rejected");
    const bad = drafts.find((d) => !d.checks.opt_out_link)!;
    const fixed = await mockApi.patchDraft(bad.id, {
      subject: bad.subject,
      body: `${bad.body}\nUnsubscribe: https://example.com/unsubscribe`,
    });
    expect(fixed.checks.opt_out_link).toBe(true);
  });

  it("blocks createCampaign when balance is below the estimate", async () => {
    for (let i = 0; i < 24; i++) debit("qualify_prospect", null);
    await expect(mockApi.createCampaign({ product_url: "https://creem.io" })).rejects.toBeInstanceOf(PaymentRequiredError);
  });

  it("replays stored history for replay campaigns and keeps ids unique after reset", async () => {
    const events: RunEvent[] = [];
    await new Promise<void>((resolve) => {
      mockApi.subscribeRun("cmp_keenable_replay", { onEvent: (e) => { events.push(e); if (e.stage === "done") resolve(); } });
    });
    expect(events.length).toBeGreaterThan(20);
    expect((await mockApi.getCampaign("cmp_keenable_replay")).roi?.pipeline_value).toBeNull();
    const a = await mockApi.createCampaign({ product_url: "https://creem.io" });
    mockControls.reset();
    const b = await mockApi.createCampaign({ product_url: "https://creem.io" });
    expect(a.id).not.toBe(b.id);
  });

  it("reports 404 on unknown campaign stream", async () => {
    const err = await new Promise<unknown>((resolve) => {
      mockApi.subscribeRun("nope", { onEvent: () => {}, onError: resolve });
    });
    expect(err).toMatchObject({ status: 404, code: "not_found" });
  });

  it("reset restores the starting balance", async () => {
    await mockControls.completeTopup("pack_500");
    expect((await mockApi.getWallet()).balance).toBe(620);
    mockControls.reset();
    expect((await mockApi.getWallet()).balance).toBe(120);
  });
});
