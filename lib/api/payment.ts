// Global store for the 402 top-up flow. No external deps: useSyncExternalStore.
// open(payment, retry, key) shows the dialog and polls the wallet every 2 s.
// When balance >= required it shows "resuming" briefly, calls each pending retry exactly once
// (one per key) and closes. cancel() and the last subscriber leaving stop polling and drop retries.
// A 402 from the run stream opens without a retry: the stream resumes on its own.
import { useSyncExternalStore } from "react";
import { api } from "./index";
import type { PaymentRequired, Wallet } from "./types";

export const PAYMENT_POLL_MS = 2000;
export const PAYMENT_RESUMING_MS = 800;

export type PaymentStatus = "idle" | "waiting" | "resuming";

export interface PaymentState {
  open: boolean;
  status: PaymentStatus;
  payment: PaymentRequired | null;
  // Latest balance from GET /api/wallet while the dialog is open.
  balance: number | null;
  // "request" when a query or mutation hit 402, "stream" when the run stream did.
  source: "request" | "stream" | null;
}

export type Retry = () => unknown;

export interface PaymentStore {
  getState(): PaymentState;
  subscribe(listener: () => void): () => void;
  // key identifies the original request (query key or mutation id). A second 402 with the
  // same key replaces the queued retry, so the original request runs once.
  open(payment: PaymentRequired, retry?: Retry, key?: string): void;
  cancel(): void;
  // Called once per successful top-up, before the retries run. Used to refresh the wallet query.
  onPaid(listener: () => void): () => void;
}

export interface PaymentStoreOptions {
  getWallet: () => Promise<Wallet>;
  pollMs?: number;
  resumingMs?: number;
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
  const resumingMs = options.resumingMs ?? PAYMENT_RESUMING_MS;
  const listeners = new Set<() => void>();
  const paidListeners = new Set<() => void>();
  let state: PaymentState = IDLE;
  let retries = new Map<string, Retry>();
  let anonymous = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  // Bumped on every close so a poll or resume timer from an old session is ignored.
  let session = 0;

  const set = (next: Partial<PaymentState>) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };

  const stopTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const close = () => {
    session += 1;
    stopTimer();
    retries = new Map();
    if (state !== IDLE) set(IDLE);
  };

  const runRetries = (pending: Retry[]) => {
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

  const finish = (mySession: number) => {
    const pending = [...retries.values()];
    retries = new Map();
    stopTimer();
    set({ status: "resuming" });
    paidListeners.forEach((listener) => {
      try {
        listener();
      } catch (error) {
        console.error("[payment] onPaid listener failed", error);
      }
    });
    runRetries(pending);
    timer = setTimeout(() => {
      if (mySession === session) close();
    }, resumingMs);
  };

  const poll = async (mySession: number) => {
    timer = null;
    try {
      const wallet = await options.getWallet();
      if (mySession !== session || state.status !== "waiting" || !state.payment) return;
      set({ balance: wallet.balance });
      if (wallet.balance >= state.payment.required) {
        finish(mySession);
        return;
      }
    } catch (error) {
      if (mySession !== session) return;
      console.error("[payment] wallet poll failed", error);
    }
    if (mySession === session && state.status === "waiting") {
      timer = setTimeout(() => void poll(mySession), pollMs);
    }
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        // The last subscriber left (the dialog unmounted): stop polling. Deferred one tick so a
        // Strict Mode unmount and remount does not close the dialog.
        setTimeout(() => {
          if (listeners.size === 0 && state.open) close();
        }, 0);
      };
    },
    open(payment, retry, key) {
      if (state.status === "resuming") close();
      if (retry) retries.set(key ?? `anon:${++anonymous}`, retry);
      if (state.open && state.payment) {
        // Already waiting: keep the larger requirement so every retry can succeed.
        if (payment.required > state.payment.required) set({ payment });
        if (retry && state.source !== "request") set({ source: "request" });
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
      stopTimer();
      timer = setTimeout(() => void poll(mySession), pollMs);
    },
    cancel: close,
    onPaid(listener) {
      paidListeners.add(listener);
      return () => {
        paidListeners.delete(listener);
      };
    },
  };
}

export const payment: PaymentStore = createPaymentStore({ getWallet: () => api.getWallet() });

export function usePayment(): PaymentState & Pick<PaymentStore, "cancel"> {
  const current = useSyncExternalStore(payment.subscribe, payment.getState, payment.getState);
  return { ...current, cancel: payment.cancel };
}
