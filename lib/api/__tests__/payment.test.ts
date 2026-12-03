import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPaymentStore } from "../payment";
import type { PaymentRequired, Wallet } from "../types";

const payment402: PaymentRequired = {
  error: "payment_required",
  balance: 12,
  required: 40,
  checkout_url: "https://www.creem.io/test/checkout/abc",
  packs: [{ id: "pack_500", credits: 500, price: { amount: 900, currency: "EUR" } }],
};

const walletOf = (balance: number): Wallet => ({ balance, ledger: [] });

describe("payment store (402 flow)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("retries once, only after balance >= required, then shows resuming briefly", async () => {
    const balances = [12, 30, 40, 540, 540];
    const getWallet = vi.fn(async () => walletOf(balances.shift() ?? 540));
    const store = createPaymentStore({ getWallet, pollMs: 2000, resumingMs: 800 });
    const retry = vi.fn();
    const paid = vi.fn();
    store.onPaid(paid);

    store.open(payment402, retry, "query:wallet");
    expect(store.getState().status).toBe("waiting");

    await vi.advanceTimersByTimeAsync(4000); // balances 12, 30
    expect(retry).not.toHaveBeenCalled();
    expect(store.getState().balance).toBe(30);

    await vi.advanceTimersByTimeAsync(2000); // balance 40 = required
    expect(retry).toHaveBeenCalledTimes(1);
    expect(paid).toHaveBeenCalledTimes(1);
    expect(store.getState().status).toBe("resuming");
    expect(store.getState().open).toBe(true);

    await vi.advanceTimersByTimeAsync(800);
    expect(store.getState().open).toBe(false);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(getWallet).toHaveBeenCalledTimes(3);
  });

  it("dedupes retries by key so the original request runs once", async () => {
    const store = createPaymentStore({ getWallet: async () => walletOf(500), pollMs: 2000 });
    const first = vi.fn();
    const second = vi.fn();
    const other = vi.fn();
    store.open(payment402, first, "mutation:a:\"drf_1\"");
    store.open(payment402, second, "mutation:a:\"drf_1\"");
    store.open(payment402, other, "query:[\"wallet\"]");
    await vi.advanceTimersByTimeAsync(2000);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(other).toHaveBeenCalledTimes(1);
  });

  it("cancel stops polling and drops the retry", async () => {
    const getWallet = vi.fn(async () => walletOf(0));
    const store = createPaymentStore({ getWallet, pollMs: 2000 });
    const retry = vi.fn();
    store.open(payment402, retry, "k");
    await vi.advanceTimersByTimeAsync(2000);
    store.cancel();
    getWallet.mockResolvedValue(walletOf(1000));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(getWallet).toHaveBeenCalledTimes(1);
    expect(retry).not.toHaveBeenCalled();
    expect(store.getState().open).toBe(false);
  });

  it("closes and stops polling when the last subscriber leaves", async () => {
    const getWallet = vi.fn(async () => walletOf(0));
    const store = createPaymentStore({ getWallet, pollMs: 2000 });
    const retry = vi.fn();
    const unsubscribe = store.subscribe(() => {});
    store.open(payment402, retry, "k");
    unsubscribe();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(store.getState().open).toBe(false);
    expect(getWallet).not.toHaveBeenCalled();
    expect(retry).not.toHaveBeenCalled();
  });

  it("a quick unsubscribe and resubscribe (Strict Mode) keeps the dialog open", async () => {
    const store = createPaymentStore({ getWallet: async () => walletOf(0), pollMs: 2000 });
    const unsubscribe = store.subscribe(() => {});
    store.open(payment402, vi.fn(), "k");
    unsubscribe();
    store.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(10);
    expect(store.getState().open).toBe(true);
    store.cancel();
  });

  it("stream 402 opens without retry and closes once paid", async () => {
    const store = createPaymentStore({ getWallet: async () => walletOf(500), pollMs: 2000, resumingMs: 800 });
    store.open(payment402);
    expect(store.getState().source).toBe("stream");
    await vi.advanceTimersByTimeAsync(2800);
    expect(store.getState().open).toBe(false);
  });
});
