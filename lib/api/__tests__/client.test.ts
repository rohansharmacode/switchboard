import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLiveApi, StreamClosedError, StreamDisconnectedError, type StreamSource } from "../client";
import { adaptPricing } from "../adapter";
import { PaymentRequiredError, SchemaMismatchError } from "../errors";
import type { RunEvent } from "../types";

class FakeSource implements StreamSource {
  static instances: FakeSource[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  constructor(readonly url: string) {
    FakeSource.instances.push(this);
  }
  close() {
    this.closed = true;
  }
  emit(event: unknown) {
    this.onmessage?.({ data: JSON.stringify(event) });
  }
}

class NamedSource extends FakeSource {
  static current: NamedSource;
  listeners = new Map<string, (event: { data: string }) => void>();
  constructor(url: string) {
    super(url);
    NamedSource.current = this;
  }
  addEventListener(type: string, listener: (event: { data: string }) => void) {
    this.listeners.set(type, listener);
  }
  emitNamed(type: string, value: unknown) {
    this.listeners.get(type)?.({ data: JSON.stringify(value) });
  }
}

const event = (id: string, overrides: Partial<RunEvent> = {}): RunEvent => ({
  id,
  ts: "2026-12-03T12:00:04Z",
  stage: "triggers",
  step: "timemachine_snapshot",
  message: "Fetched stripe.com/pricing",
  source: "keenable",
  credits_delta: -2,
  counters: { keenable_calls: 1, builtwith_lookups: 0, credits_spent: 2, credits_refunded: 0 },
  ...overrides,
});

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("live client", () => {
  beforeEach(() => {
    FakeSource.instances = [];
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("SSE dedupes by id and resumes with last_event_id after backoff", async () => {
    const api = createLiveApi({ baseUrl: () => "https://api.test", EventSource: FakeSource });
    const onEvent = vi.fn();
    const onError = vi.fn();
    const unsubscribe = api.subscribeRun("cmp_1", { onEvent, onError });

    const first = FakeSource.instances[0];
    expect(first.url).toBe("https://api.test/api/campaigns/cmp_1/events");
    first.emit(event("evt_1"));
    first.emit(event("evt_1"));
    first.emit(event("evt_2"));
    expect(onEvent.mock.calls.map(([e]) => e.id)).toEqual(["evt_1", "evt_2"]);

    first.onerror?.();
    expect(first.closed).toBe(true);
    expect(onError.mock.calls[0][0]).toBeInstanceOf(StreamDisconnectedError);
    await vi.advanceTimersByTimeAsync(999);
    expect(FakeSource.instances).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    const second = FakeSource.instances[1];
    expect(second.url).toBe("https://api.test/api/campaigns/cmp_1/events?last_event_id=evt_2");

    // The server replays evt_2 on resume: it is dropped.
    second.emit(event("evt_2"));
    second.emit(event("evt_3", { stage: "done", step: "done" }));
    expect(onEvent.mock.calls.map(([e]) => e.id)).toEqual(["evt_1", "evt_2", "evt_3"]);
    expect(second.closed).toBe(true);
    unsubscribe();
  });

  it("receives named SSE events from the backend", () => {
    const api = createLiveApi({ baseUrl: () => "https://api.test", EventSource: NamedSource });
    const onEvent = vi.fn();
    api.subscribeRun("cmp_1", { onEvent });
    NamedSource.current.emitNamed("builtwith_change_lookup", event("1", { step: "builtwith_change_lookup", source: "builtwith" }));
    NamedSource.current.emitNamed("paid", event("2", { stage: "pipeline", step: "paid", source: "creem" }));
    expect(onEvent.mock.calls.map(([e]) => e.step)).toEqual(["builtwith_change_lookup", "paid"]);
  });

  it("backs off 1, 2, 4, 8 s", async () => {
    const api = createLiveApi({ baseUrl: () => "https://api.test", EventSource: FakeSource });
    const onError = vi.fn();
    api.subscribeRun("cmp_1", { onEvent: vi.fn(), onError });
    for (let i = 0; i < 5; i++) {
      FakeSource.instances[i].onerror?.();
      await vi.advanceTimersByTimeAsync(8000);
    }
    expect(onError.mock.calls.map(([e]) => e.retryInMs)).toEqual([1000, 2000, 4000, 8000, 8000]);
  });

  it("delivers a payment_required stream event to onEvent", () => {
    const api = createLiveApi({ baseUrl: () => "https://api.test", EventSource: FakeSource });
    const onEvent = vi.fn();
    api.subscribeRun("cmp_1", { onEvent });
    FakeSource.instances[0].emit(
      event("evt_9", {
        step: "payment_required",
        credits_delta: 0,
        payment: {
          error: "payment_required",
          balance: 1,
          required: 40,
          checkout_url: "https://www.creem.io/test/checkout/x",
          packs: [],
        },
      }),
    );
    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(onEvent.mock.calls[0][0].payment.required).toBe(40);
  });

  it("schema mismatch throws SchemaMismatchError and logs paths", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(async () => jsonResponse(200, { balance: "lots", ledger: [] }));
    const api = createLiveApi({ baseUrl: () => "https://api.test", fetch: fetchMock as unknown as typeof fetch });
    const promise = api.getWallet();
    await expect(promise).rejects.toBeInstanceOf(SchemaMismatchError);
    await promise.catch((e: SchemaMismatchError) => {
      expect(e.endpoint).toBe("GET /api/wallet");
      expect(e.issues[0]).toMatch(/^balance:/);
    });
    expect(error).toHaveBeenCalled();
  });

  it("a bad SSE event is skipped without killing the stream", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const api = createLiveApi({ baseUrl: () => "https://api.test", EventSource: FakeSource });
    const onEvent = vi.fn();
    const onError = vi.fn();
    api.subscribeRun("cmp_1", { onEvent, onError });
    FakeSource.instances[0].emit({ id: "evt_bad" });
    FakeSource.instances[0].emit(event("evt_ok"));
    expect(onError.mock.calls[0][0]).toBeInstanceOf(SchemaMismatchError);
    expect(onEvent).toHaveBeenCalledTimes(1);
  });

  it("HTTP 402 throws PaymentRequiredError with the validated body", async () => {
    const body = {
      error: "payment_required",
      balance: 12,
      required: 40,
      checkout_url: "https://www.creem.io/test/checkout/abc",
      packs: [{ id: "pack_500", credits: 500, price: { amount: 900, currency: "EUR" } }],
    };
    const fetchMock = vi.fn(async () => jsonResponse(402, body));
    const api = createLiveApi({ baseUrl: () => "https://api.test", fetch: fetchMock as unknown as typeof fetch });
    const error = await api.approveDraft("drf_1").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PaymentRequiredError);
    expect((error as PaymentRequiredError).payment.required).toBe(40);
  });

  it("rerunCampaign posts to the rerun route and returns the new campaign", async () => {
    const fresh = { id: "cmp_new", product_name: "Creem", product_url: "https://creem.io/", status: "running", created_at: "2026-12-03T15:00:00Z" };
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => jsonResponse(201, fresh));
    const api = createLiveApi({ baseUrl: () => "https://api.test", fetch: fetchMock as unknown as typeof fetch });
    await expect(api.rerunCampaign("cmp_old")).resolves.toMatchObject({ id: "cmp_new", status: "running" });
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.test/api/campaigns/cmp_old/rerun");
    expect(fetchMock.mock.calls[0][1]?.method).toBe("POST");
  });

  it("gives up after 6 failed reconnects with StreamClosedError gave_up", async () => {
    const api = createLiveApi({ baseUrl: () => "https://api.test", EventSource: FakeSource });
    const onError = vi.fn();
    api.subscribeRun("cmp_1", { onEvent: vi.fn(), onError });
    for (let i = 0; i < 7; i++) {
      // An HTTP error after open looks the same to EventSource: onopen may fire, then onerror.
      FakeSource.instances[i].onopen?.();
      FakeSource.instances[i].onerror?.();
      await vi.advanceTimersByTimeAsync(8000);
    }
    expect(FakeSource.instances).toHaveLength(7);
    const last = onError.mock.calls.at(-1)?.[0];
    expect(last).toBeInstanceOf(StreamClosedError);
    expect(last.reason).toBe("gave_up");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSource.instances).toHaveLength(7);
  });

  it("an invalid done event advances lastId and closes the stream", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const api = createLiveApi({ baseUrl: () => "https://api.test", EventSource: FakeSource });
    const onError = vi.fn();
    api.subscribeRun("cmp_1", { onEvent: vi.fn(), onError });
    const source = FakeSource.instances[0];
    source.emit({ id: "evt_done", stage: "done" });
    expect(source.closed).toBe(true);
    const closedError = onError.mock.calls.at(-1)?.[0];
    expect(closedError).toBeInstanceOf(StreamClosedError);
    expect(closedError.reason).toBe("done");
    source.onerror?.();
    expect(FakeSource.instances).toHaveLength(1);
  });

  it("live mode with an empty base URL uses same-origin relative paths", () => {
    const api = createLiveApi({ baseUrl: () => "", EventSource: FakeSource });
    api.subscribeRun("cmp_1", { onEvent: vi.fn() });
    expect(FakeSource.instances[0].url).toBe("/api/campaigns/cmp_1/events");
  });

  it("pricing adapter accepts a bare array or items or prices", () => {
    const item = { action: "keenable_search", credits: 1 };
    expect(adaptPricing([item])).toEqual([item]);
    expect(adaptPricing({ items: [item] })).toEqual([item]);
    expect(adaptPricing({ prices: [item] })).toEqual([item]);
  });
});
