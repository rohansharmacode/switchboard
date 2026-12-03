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

describe("payment store (402 flow)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("retries once, only after balance >= required", async () => {
    const balances = [12, 30, 40, 540, 540];
    const getWallet = vi.fn(async (): Promise<Wallet> => ({ balance: balances.shift() ?? 540, ledger: [] }));
    const store = createPaymentStore({ getWallet, pollMs: 2000 });
    const retry = vi.fn();

    store.open(payment402, retry);
    expect(store.getState().open).toBe(true);
    expect(store.getState().status).toBe("waiting");

    await vi.advanceTimersByTimeAsync(2000); // balance 12
    await vi.advanceTimersByTimeAsync(2000); // balance 30
    expect(retry).not.toHaveBeenCalled();
    expect(store.getState().balance).toBe(30);

    await vi.advanceTimersByTimeAsync(2000); // balance 40 = required
    expect(retry).toHaveBeenCalledTimes(1);
    expect(store.getState().open).toBe(false);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(getWallet).toHaveBeenCalledTimes(3);
  });

  it("cancel stops polling and drops the retry", async () => {
    const getWallet = vi.fn(async (): Promise<Wallet> => ({ balance: 0, ledger: [] }));
    const store = createPaymentStore({ getWallet, pollMs: 2000 });
    const retry = vi.fn();
    store.open(payment402, retry);
    await vi.advanceTimersByTimeAsync(2000);
    store.cancel();
    getWallet.mockResolvedValue({ balance: 1000, ledger: [] });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(getWallet).toHaveBeenCalledTimes(1);
    expect(retry).not.toHaveBeenCalled();
    expect(store.getState().open).toBe(false);
  });

  it("stream 402 opens without retry and closes once paid", async () => {
    const getWallet = vi.fn(async (): Promise<Wallet> => ({ balance: 500, ledger: [] }));
    const store = createPaymentStore({ getWallet, pollMs: 2000 });
    store.open(payment402);
    expect(store.getState().source).toBe("stream");
    await vi.advanceTimersByTimeAsync(2000);
    expect(store.getState().open).toBe(false);
  });
});
