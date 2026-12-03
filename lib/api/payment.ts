// Global store for the 402 top-up flow. No external deps: useSyncExternalStore.
// open(payment, retry) shows the dialog and polls the wallet every 2 s.
// When balance >= required it calls each pending retry exactly once and closes.
// A 402 from the run stream opens without a retry: the stream resumes on its own.
import { useSyncExternalStore } from "react";
import { api } from "./index";
import type { PaymentRequired, Wallet } from "./types";

export const PAYMENT_POLL_MS = 2000;

export type PaymentStatus = "idle" | "waiting" | "resuming";

export interface PaymentState {
  open: boolean;
  status: PaymentStatus;
  payment: PaymentRequired | null;
  // Latest balance from GET /api/wallet while the dialog is open. Null until the first poll.
  balance: number | null;
  // "request" when a query or mutation hit 402, "stream" when the run stream did.
  source: "request" | "stream" | null;
}

export type Retry = () => unknown;

export interface PaymentStore {
  getState(): PaymentState;
  subscribe(listener: () => void): () => void;
  open(payment: PaymentRequired, retry?: Retry): void;
  cancel(): void;
}

export interface PaymentStoreOptions {
  getWallet: () => Promise<Wallet>;
  pollMs?: number;
}

const IDLE: PaymentState = {
  open: false,
  status: "idle",
  payment: null,
  balance: null,
  source: null,
};

export function createPaymentStore(options: PaymentStoreOptions): PaymentStore {
  const pollMs = options.pollMs ?? PAYMENT_POLL_MS;
  const listeners = new Set<() => void>();
  let state: PaymentState = IDLE;
  let retries: Retry[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  // Bumped on every close so a poll in flight from an old session is ignored.
  let session = 0;

  const set = (next: Partial<PaymentState>) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };

  const stopPolling = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const close = () => {
    session += 1;
    stopPolling();
    retries = [];
    set(IDLE);
  };

  const finish = () => {
    const pending = retries;
    set({ status: "resuming" });
    close();
    for (const retry of pending) {
      try {
        Promise.resolve(retry()).catch((error: unknown) => {
          console.error("[payment] retry failed", error);
        });
      } catch (error) {
        console.error("[payment] retry failed", error);
      }
    }
  };

  const poll = async (mySession: number) => {
    timer = null;
    try {
      const wallet = await options.getWallet();
      if (mySession !== session || !state.payment) return;
      set({ balance: wallet.balance });
      if (wallet.balance >= state.payment.required) {
        finish();
        return;
      }
    } catch (error) {
      if (mySession !== session) return;
      console.error("[payment] wallet poll failed", error);
    }
    if (mySession === session) timer = setTimeout(() => void poll(mySession), pollMs);
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    open(payment, retry) {
      if (retry) retries.push(retry);
      if (state.open && state.payment) {
        // Already waiting: keep the larger requirement so every retry can succeed.
        if (payment.required > state.payment.required) set({ payment });
        if (retry) set({ source: "request" });
        return;
      }
      set({
        open: true,
        status: "waiting",
        payment,
        balance: payment.balance,
        source: retry ? "request" : "stream",
      });
      const mySession = session;
      stopPolling();
      timer = setTimeout(() => void poll(mySession), pollMs);
    },
    cancel: close,
  };
}

export const payment: PaymentStore = createPaymentStore({ getWallet: () => api.getWallet() });

export function usePayment(): PaymentState & Pick<PaymentStore, "cancel"> {
  const current = useSyncExternalStore(payment.subscribe, payment.getState, payment.getState);
  return { ...current, cancel: payment.cancel };
}
