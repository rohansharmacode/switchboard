"use client";
// TanStack Query hooks for every SwitchboardApi method, plus the run stream hook.
// Components call these hooks and never call fetch or lib/api/client.ts directly.
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import type { ProspectFilters } from "./api";
import { StreamClosedError, StreamDisconnectedError } from "./client";
import { PaymentRequiredError } from "./errors";
import { api } from "./index";
import { payment } from "./payment";
import type {
  Counters,
  CreateCampaignInput,
  Draft,
  DraftPatch,
  PaymentRequired,
  RunEvent,
} from "./types";

export const WALLET_INVALIDATE_THROTTLE_MS = 2000;
// A payment_required event opens the dialog only if no later event follows within this window.
// On reload the replayed history arrives in one burst, so a resolved pause never opens it.
export const STREAM_PAYMENT_SETTLE_MS = 300;

export const queryKeys = {
  all: ["switchboard"] as const,
  campaigns: () => ["switchboard", "campaigns"] as const,
  campaign: (id: string) => ["switchboard", "campaign", id] as const,
  estimate: (input: CreateCampaignInput) => ["switchboard", "estimate", input] as const,
  competitors: (campaignId: string) => ["switchboard", "campaign", campaignId, "competitors"] as const,
  prospects: (campaignId: string, filters?: ProspectFilters) =>
    ["switchboard", "campaign", campaignId, "prospects", filters ?? {}] as const,
  outreach: (campaignId: string) => ["switchboard", "campaign", campaignId, "outreach"] as const,
  wallet: () => ["switchboard", "wallet"] as const,
  pricing: () => ["switchboard", "pricing"] as const,
};

// Runs a query function. On 402 opens the payment dialog with a retry that refetches this query.
function withPayment<T>(client: QueryClient, key: QueryKey, fn: () => Promise<T>): () => Promise<T> {
  return async () => {
    try {
      return await fn();
    } catch (error) {
      if (error instanceof PaymentRequiredError) {
        payment.open(
          error.payment,
          () => client.refetchQueries({ queryKey: key, exact: true }),
          `query:${JSON.stringify(key)}`,
        );
      }
      throw error;
    }
  };
}

function usePaidQuery<T>(key: QueryKey, fn: () => Promise<T>, enabled = true) {
  const client = useQueryClient();
  return useQuery({ queryKey: key, queryFn: withPayment(client, key, fn), enabled });
}

// Queries

export function useCampaigns(enabled = true) {
  return usePaidQuery(queryKeys.campaigns(), () => api.listCampaigns(), enabled);
}

export function useCampaign(id: string | undefined) {
  return usePaidQuery(queryKeys.campaign(id ?? ""), () => api.getCampaign(id ?? ""), !!id);
}

export function useEstimate(input: CreateCampaignInput | null) {
  return usePaidQuery(
    queryKeys.estimate(input ?? { product_url: "" }),
    () => api.estimate(input as CreateCampaignInput),
    !!input,
  );
}

export function useCompetitors(campaignId: string | undefined) {
  return usePaidQuery(
    queryKeys.competitors(campaignId ?? ""),
    () => api.getCompetitors(campaignId ?? ""),
    !!campaignId,
  );
}

export function useProspects(campaignId: string | undefined, filters?: ProspectFilters) {
  return usePaidQuery(
    queryKeys.prospects(campaignId ?? "", filters),
    () => api.getProspects(campaignId ?? "", filters),
    !!campaignId,
  );
}

export function useOutreach(campaignId: string | undefined) {
  return usePaidQuery(
    queryKeys.outreach(campaignId ?? ""),
    () => api.getOutreach(campaignId ?? ""),
    !!campaignId,
  );
}

export function useWallet() {
  return usePaidQuery(queryKeys.wallet(), () => api.getWallet());
}

export function usePricing() {
  return usePaidQuery(queryKeys.pricing(), () => api.getPricing());
}

// Mutations

interface PaidMutationOptions<TData, TVars> {
  onSuccess?: (data: TData, vars: TVars) => void;
}

// A mutation that opens the payment dialog on 402 and re-runs itself once after top-up.
// It invalidates the wallet after every settle. update runs on success to patch cached data.
function usePaidMutation<TData, TVars>(
  fn: (vars: TVars) => Promise<TData>,
  update: (client: QueryClient, data: TData, vars: TVars) => void,
  options?: PaidMutationOptions<TData, TVars>,
) {
  const client = useQueryClient();
  const mutationId = useId();
  const retryRef = useRef<((vars: TVars) => Promise<TData>) | null>(null);
  const mutation = useMutation<TData, Error, TVars>({
    mutationFn: fn,
    onSuccess: (data, vars) => {
      update(client, data, vars);
      options?.onSuccess?.(data, vars);
    },
    onError: (error, vars) => {
      if (error instanceof PaymentRequiredError) {
        payment.open(
          error.payment,
          () => retryRef.current?.(vars),
          `mutation:${mutationId}:${JSON.stringify(vars)}`,
        );
      }
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.wallet() });
    },
  });
  const { mutateAsync } = mutation;
  useEffect(() => {
    retryRef.current = mutateAsync;
  }, [mutateAsync]);
  return mutation;
}

const noUpdate = () => {};

const refreshCampaignList = (client: QueryClient) => void client.invalidateQueries({ queryKey: queryKeys.campaigns() });

export function useCreateCampaign(options?: PaidMutationOptions<Awaited<ReturnType<typeof api.createCampaign>>, CreateCampaignInput>) {
  return usePaidMutation((input: CreateCampaignInput) => api.createCampaign(input), refreshCampaignList, options);
}

export function useRerunCampaign(options?: PaidMutationOptions<Awaited<ReturnType<typeof api.rerunCampaign>>, string>) {
  return usePaidMutation((id: string) => api.rerunCampaign(id), refreshCampaignList, options);
}

// Puts the returned draft into that campaign's cached outreach list. No refetch needed.
function updateDraftIn(campaignId: string) {
  return (client: QueryClient, draft: Draft) => {
    client.setQueryData<Draft[]>(queryKeys.outreach(campaignId), (list) =>
      list?.map((existing) => (existing.id === draft.id ? draft : existing)),
    );
  };
}

export function useApproveDraft(campaignId: string, options?: PaidMutationOptions<Draft, string>) {
  return usePaidMutation((draftId: string) => api.approveDraft(draftId), updateDraftIn(campaignId), options);
}

export function useRejectDraft(campaignId: string, options?: PaidMutationOptions<Draft, string>) {
  return usePaidMutation((draftId: string) => api.rejectDraft(draftId), updateDraftIn(campaignId), options);
}

export function usePatchDraft(
  campaignId: string,
  options?: PaidMutationOptions<Draft, { draftId: string; patch: DraftPatch }>,
) {
  return usePaidMutation(
    ({ draftId, patch }: { draftId: string; patch: DraftPatch }) => api.patchDraft(draftId, patch),
    updateDraftIn(campaignId),
    options,
  );
}

export function useTopup(
  options?: PaidMutationOptions<Awaited<ReturnType<typeof api.topup>>, string>,
) {
  return usePaidMutation((packId: string) => api.topup(packId), noUpdate, options);
}

// Run stream

export type RunStreamStatus = "connecting" | "open" | "reconnecting" | "done" | "error";

export interface RunStreamState {
  events: RunEvent[];
  counters: Counters | null;
  status: RunStreamStatus;
  // Set while the run is paused on a 402. Cleared by the next event.
  payment: PaymentRequired | null;
}

const INITIAL_STREAM: RunStreamState = {
  events: [],
  counters: null,
  status: "connecting",
  payment: null,
};

export function isPaymentEvent(event: RunEvent): event is RunEvent & { payment: PaymentRequired } {
  return event.step === "payment_required" && !!event.payment;
}

// Pure reducer for one stream event. Dedupes by id, so a replay after reconnect is safe.
export function applyRunEvent(state: RunStreamState, event: RunEvent): RunStreamState {
  if (state.events.some((existing) => existing.id === event.id)) return state;
  return {
    events: [...state.events, event],
    counters: event.counters,
    status: event.stage === "done" ? "done" : "open",
    payment: isPaymentEvent(event) ? event.payment : null,
  };
}

export function useRunStream(campaignId: string | undefined): RunStreamState {
  const client = useQueryClient();
  const [stream, setStream] = useState<{ id: string | undefined; state: RunStreamState }>({
    id: campaignId,
    state: INITIAL_STREAM,
  });

  useEffect(() => {
    if (!campaignId) return;
    let done = false;
    let started = false;
    let lastInvalidate = 0;
    let trailing: ReturnType<typeof setTimeout> | null = null;
    let paymentTimer: ReturnType<typeof setTimeout> | null = null;
    const clearPaymentTimer = () => {
      if (paymentTimer) clearTimeout(paymentTimer);
      paymentTimer = null;
    };

    const update = (fn: (state: RunStreamState) => RunStreamState) =>
      setStream((prev) => ({
        id: campaignId,
        state: fn(prev.id === campaignId ? prev.state : INITIAL_STREAM),
      }));

    const invalidateWallet = () => {
      lastInvalidate = Date.now();
      void client.invalidateQueries({ queryKey: queryKeys.wallet() });
    };
    // At most once per 2 s, with one trailing call so the final balance is fresh.
    const throttledWallet = () => {
      const wait = WALLET_INVALIDATE_THROTTLE_MS - (Date.now() - lastInvalidate);
      if (wait <= 0) return invalidateWallet();
      if (!trailing) {
        trailing = setTimeout(() => {
          trailing = null;
          invalidateWallet();
        }, wait);
      }
    };

    let unsubscribe: (() => void) | null = null;
    try {
      unsubscribe = api.subscribeRun(campaignId, {
        onOpen: () => update((state) => ({ ...state, status: done ? "done" : "open" })),
        onEvent: (event) => {
          if (event.credits_delta !== 0) throttledWallet();
          // Any later event means an earlier pause was resolved: do not open for it.
          clearPaymentTimer();
          if (isPaymentEvent(event)) {
            const body = event.payment;
            paymentTimer = setTimeout(() => {
              paymentTimer = null;
              payment.open(body);
            }, STREAM_PAYMENT_SETTLE_MS);
          }
          if (!started) {
            // The run has begun: refetch so the status reads Running, not Queued.
            started = true;
            void client.invalidateQueries({ queryKey: queryKeys.campaign(campaignId) });
          }
          if (event.stage === "done") {
            done = true;
            void client.invalidateQueries({ queryKey: queryKeys.campaign(campaignId) });
          }
          update((state) => applyRunEvent(state, event));
        },
        onError: (error) => {
          // Schema mismatches are logged by the client and skipped; the stream continues.
          if (error instanceof StreamDisconnectedError && !done) {
            update((state) => ({ ...state, status: "reconnecting" }));
          } else if (error instanceof StreamClosedError) {
            if (error.reason === "done") done = true;
            update((state) => ({ ...state, status: error.reason === "done" ? "done" : "error" }));
          }
        },
      });
    } catch (error) {
      console.error("[api] run stream failed to open", error);
      queueMicrotask(() => update((state) => ({ ...state, status: "error" })));
    }

    return () => {
      unsubscribe?.();
      if (trailing) clearTimeout(trailing);
      clearPaymentTimer();
    };
  }, [campaignId, client]);

  return stream.id === campaignId ? stream.state : INITIAL_STREAM;
}
