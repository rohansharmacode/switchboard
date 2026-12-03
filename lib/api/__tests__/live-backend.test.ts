// Feeds real backend payloads (fixtures/backend-live.json, captured from backend/main.py)
// through the live client: fetch -> adapter.ts -> Zod. Any schema drift fails here.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLiveApi, type StreamSource } from "../client";
import { ApiResponseError, PaymentRequiredError } from "../errors";
import { RunEvent } from "../types";
import { adaptRunEvent } from "../adapter";
import backend from "./fixtures/backend-live.json";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Answers each path with the captured body, like the FastAPI app on the same origin.
function backendFetch(overrides: Record<string, Response> = {}) {
  const calls: string[] = [];
  const impl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    const path = url.replace(/^https?:\/\/[^/]+/, "").split("?")[0];
    if (overrides[path]) return overrides[path];
    if (path === "/api/campaigns/estimate") return json(200, backend.estimate);
    if (path === "/api/campaigns" && init?.method === "GET") return json(200, backend.campaigns);
    if (path === "/api/campaigns") return json(201, backend.campaign);
    if (path === "/api/campaigns/cmp_run") return json(200, backend.campaign);
    if (path === "/api/campaigns/cmp_run/competitors") return json(200, backend.competitors);
    if (path === "/api/campaigns/cmp_run/prospects") return json(200, backend.prospects);
    if (path === "/api/campaigns/cmp_run/outreach") return json(200, backend.outreach);
    if (path === "/api/wallet") return json(200, backend.wallet);
    if (path === "/api/wallet/topup") return json(200, backend.topup);
    if (path === "/api/pricing") return json(200, backend.pricing);
    return json(404, backend.error_404);
  });
  return { impl: impl as unknown as typeof fetch, calls };
}

class NamedSource implements StreamSource {
  static instances: NamedSource[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  listeners = new Map<string, (event: { data: string }) => void>();
  constructor(readonly url: string) {
    NamedSource.instances.push(this);
  }
  addEventListener(type: string, listener: (event: { data: string }) => void) {
    this.listeners.set(type, listener);
  }
  close() {
    this.closed = true;
  }
  // Mirrors the browser: a named SSE event only reaches the listener for that name.
  emitNamed(type: string, data: unknown) {
    this.listeners.get(type)?.({ data: JSON.stringify(data) });
  }
}

const last = backend.events[backend.events.length - 1].data;
// Shapes built from emit() in backend/main.py for events the capture run did not produce.
const paidEvent = { ...last, id: "26", stage: "prospects", step: "paid", message: "Top-up paid", source: "creem", credits_delta: 0 };
const errorEvent = { ...last, id: "27", stage: "done", step: "error", message: "No direct competitor pricing page was verified", source: "system", credits_delta: 0 };
const cacheHitEvent = { ...last, id: "28", stage: "prospects", step: "builtwith_cache_hit", message: "Looked up Rival installations", source: "builtwith", credits_delta: 0 };
const refundEvent = { ...last, id: "29", stage: "done", step: "counters", message: "Failed run credits refunded", source: "system", credits_delta: 20 };

describe("live client against real backend payloads", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    NamedSource.instances = [];
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    errorSpy.mockRestore();
  });

  it("parses every REST response with no schema mismatch", async () => {
    const { impl } = backendFetch();
    const api = createLiveApi({ baseUrl: () => "", fetch: impl });
    const input = { product_url: "https://example.com" };

    await expect(api.estimate(input)).resolves.toEqual(backend.estimate);
    const campaign = await api.createCampaign(input);
    expect(campaign).toMatchObject({ id: "cmp_run", status: "done", product_url: "https://demo.com/" });
    expect(campaign.roi?.pipeline_value).toBeNull();
    expect(campaign.roi?.pipeline_value_is_estimate).toBe(true);
    await expect(api.getCampaign("cmp_run")).resolves.toEqual(campaign);
    const listed = await api.listCampaigns();
    expect(listed.map((c) => c.id)).toEqual(["cmp_run"]);
    expect(listed[0].roi?.credits_spent).toBe(campaign.roi?.credits_spent);

    const competitors = await api.getCompetitors("cmp_run");
    expect(competitors).toHaveLength(backend.competitors.length);
    expect(competitors[0].triggers.map((t) => t.type)).toEqual(["price_change", "tech_removed"]);

    const prospects = await api.getProspects("cmp_run", { min_score: 0 });
    expect(prospects.map((p) => p.status)).toEqual(["qualified", "unqualified"]);
    expect(prospects[1].credits_refunded).toBe(40);
    expect(prospects[0].evidence.map((e) => e.source)).toEqual(["builtwith", "keenable"]);

    await expect(api.getOutreach("cmp_run")).resolves.toEqual([]);

    const wallet = await api.getWallet();
    expect(wallet.balance).toBe(backend.wallet.balance);
    expect(wallet.ledger.map((e) => e.kind)).toEqual(backend.wallet.ledger.map((e) => e.kind));
    expect(wallet.packs).toEqual(backend.wallet.packs);

    await expect(api.topup("pack_500")).resolves.toEqual(backend.topup);
    await expect(api.getPricing()).resolves.toEqual(backend.pricing);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("an empty base URL calls the same origin with relative paths", async () => {
    const { impl, calls } = backendFetch();
    const api = createLiveApi({ baseUrl: () => "", fetch: impl, EventSource: NamedSource });
    await api.getWallet();
    expect(calls).toEqual(["/api/wallet"]);
    api.subscribeRun("cmp_run", { onEvent: vi.fn() });
    expect(NamedSource.instances[0].url).toBe("/api/campaigns/cmp_run/events");

    // "/" (the Vercel default in next.config.ts) behaves the same.
    const slash = backendFetch();
    await createLiveApi({ baseUrl: () => "/", fetch: slash.impl }).getPricing();
    expect(slash.calls).toEqual(["/api/pricing"]);
  });

  it("maps the backend 402 body to PaymentRequiredError", async () => {
    const { impl } = backendFetch({ "/api/campaigns": json(402, backend.payment_required_402) });
    const api = createLiveApi({ baseUrl: () => "", fetch: impl });
    const error = await api.createCampaign({ product_url: "https://example.com" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PaymentRequiredError);
    expect((error as PaymentRequiredError).payment).toEqual(backend.payment_required_402);
  });

  it("maps backend error bodies to ApiResponseError", async () => {
    const { impl } = backendFetch({
      "/api/campaigns/estimate": json(422, backend.error_422),
      "/api/wallet/topup": json(503, { error: "configuration_error", message: "Creem top-up product is required" }),
    });
    const api = createLiveApi({ baseUrl: () => "", fetch: impl });
    await expect(api.getCampaign("cmp_missing")).rejects.toMatchObject({ status: 404, code: "not_found" });
    await expect(api.estimate({ product_url: "https://example.com" })).rejects.toMatchObject({ status: 422, code: "validation_error" });
    const error = await api.topup("pack_500").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiResponseError);
    expect(error).toMatchObject({ status: 503, code: "configuration_error" });
  });

  it("every captured SSE event and every event name parses and arrives once", () => {
    const api = createLiveApi({ baseUrl: () => "", EventSource: NamedSource });
    const onEvent = vi.fn();
    const onError = vi.fn();
    api.subscribeRun("cmp_run", { onEvent, onError });
    const source = NamedSource.instances[0];
    for (const e of backend.events) source.emitNamed(e.event, e.data);

    expect(onError).not.toHaveBeenCalled();
    expect(onEvent.mock.calls.map(([e]) => e.id)).toEqual(backend.events.map((e) => e.sse_id));
    const payment = onEvent.mock.calls.map(([e]) => e as RunEvent).find((e) => e.step === "payment_required");
    expect(payment?.payment?.required).toBe(40);
    expect(payment?.checkout_url).toBe(payment?.payment?.checkout_url);
    expect(source.closed).toBe(true);
  });

  it("dedupes a replay after a Last-Event-ID resume", () => {
    vi.useFakeTimers();
    try {
      const api = createLiveApi({ baseUrl: () => "", EventSource: NamedSource });
      const onEvent = vi.fn();
      api.subscribeRun("cmp_run", { onEvent });
      const first = NamedSource.instances[0];
      const head = backend.events.slice(0, 5);
      for (const e of head) first.emitNamed(e.event, e.data);
      first.onerror?.();
      vi.advanceTimersByTime(1000);
      const second = NamedSource.instances[1];
      expect(second.url).toBe("/api/campaigns/cmp_run/events?last_event_id=5");
      // The backend replays from seq > 5, but a proxy may resend the last one.
      for (const e of backend.events.slice(4, 8)) second.emitNamed(e.event, e.data);
      expect(onEvent.mock.calls.map(([e]) => e.id)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("accepts llm_step events from main and from draft PR #18 (claude/live-backend)", () => {
    const captured = backend.events.find((e) => e.data.step === "llm_step")!.data as Record<string, unknown> & { counters: Record<string, unknown> };
    expect(RunEvent.parse(adaptRunEvent(captured)).llm?.model).toBe("deepseek-4-1-flash-1017");
    // The same event as a backend without Verda usage sent it.
    const { llm: _llm, ...withoutLlm } = captured;
    const { llm_calls: _calls, llm_cost_usd: _cost, ...plainCounters } = captured.counters;
    void _llm;
    void _calls;
    void _cost;
    const mainStep = { ...withoutLlm, counters: plainCounters };
    // Shape from emit() and providers.py on claude/live-backend.
    const prStep = {
      ...mainStep,
      llm: { provider: "verda", region: "DE", model: "deepseek-4-1-flash-1017", fallback: false, latency_ms: 812, input_tokens: 1000, output_tokens: 200, cache_read_tokens: 400, tokens: 1200, cost_usd: 0.0001062 },
      counters: { ...mainStep.counters, llm_calls: 1, llm_cost_usd: 0.0001062 },
    };
    const main = RunEvent.parse(adaptRunEvent(mainStep));
    expect(main.llm).toBeUndefined();
    expect(main.counters.llm_calls).toBeUndefined();

    const pr = RunEvent.parse(adaptRunEvent(prStep));
    expect(pr.llm).toEqual({ model: "deepseek-4-1-flash-1017", latency_ms: 812, tokens: 1200, cost_usd: 0.0001062 });
    expect(pr.counters).toMatchObject({ llm_calls: 1, llm_cost_usd: 0.0001062 });

    // Every llm field is optional: tokens come from the split counts, an incomplete block is dropped.
    const { tokens: _tokens, ...noTotal } = prStep.llm;
    void _tokens;
    expect(RunEvent.parse(adaptRunEvent({ ...prStep, llm: noTotal })).llm?.tokens).toBe(1200);
    const partial = RunEvent.parse(adaptRunEvent({ ...prStep, llm: { provider: "verda", fallback: true }, counters: { ...prStep.counters, llm_cost_usd: null } }));
    expect(partial.llm).toBeUndefined();
    expect(partial.counters.llm_cost_usd).toBeUndefined();
    expect(partial.counters.llm_calls).toBe(1);
    expect(RunEvent.safeParse(adaptRunEvent({ ...prStep, llm: null })).success).toBe(true);
  });

  it("paid, error, cache hit and refund events from main.py parse", () => {
    for (const raw of [paidEvent, errorEvent, cacheHitEvent, refundEvent]) {
      expect(RunEvent.safeParse(adaptRunEvent(raw)).success).toBe(true);
    }
    const api = createLiveApi({ baseUrl: () => "", EventSource: NamedSource });
    const onEvent = vi.fn();
    api.subscribeRun("cmp_run", { onEvent });
    const source = NamedSource.instances[0];
    source.emitNamed("paid", paidEvent);
    source.emitNamed("step", cacheHitEvent);
    source.emitNamed("counters", refundEvent);
    source.emitNamed("error", errorEvent);
    expect(onEvent.mock.calls.map(([e]) => e.step)).toEqual(["paid", "builtwith_cache_hit", "counters", "error"]);
    expect(source.closed).toBe(true);
  });
});
