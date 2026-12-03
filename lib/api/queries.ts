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
import { useEffect, useRef, useState } from "react";
import type { ProspectFilters } from "./api";
import { StreamDisconnectedError } from "./client";
import { PaymentRequiredError } from "./errors";
import { api } from "./index";
import { payment } from "./payment";
import type {
  Counters,
  CreateCampaignInput,
  DraftPatch,
  PaymentRequired,
  RunEvent,
} from "./types";

export const WALLET_INVALIDATE_THROTTLE_MS = 2000;

export const queryKeys = {
  all: ["switchboard"] as const,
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
        payment.open(error.payment, () => client.refetchQueries({ queryKey: key, exact: true }));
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
// It invalidates the wallet after every settle.
function usePaidMutation<TData, TVars>(
  fn: (vars: TVars) => Promise<TData>,
  invalidate: (client: QueryClient, data: TData | undefined, vars: TVars) => void,
  options?: PaidMutationOptions<TData, TVars>,
) {
  const client = useQueryClient();
  const retryRef = useRef<((vars: TVars) => Promise<TData>) | null>(null);
  const mutation = useMutation<TData, Error, TVars>({
    mutationFn: fn,
    onSuccess: (data, vars) => options?.onSuccess?.(data, vars),
    onError: (error, vars) => {
      if (error instanceof PaymentRequiredError) {
        payment.open(error.payment, () => retryRef.current?.(vars));
      }
    },
    onSettled: (data, _error, vars) => {
      void client.invalidateQueries({ queryKey: queryKeys.wallet() });
      invalidate(client, data, vars);
    },
  });
  const { mutateAsync } = mutation;
  useEffect(() => {
    retryRef.current = mutateAsync;
  }, [mutateAsync]);
  return mutation;
}

const noInvalidate = () => {};

export function useCreateCampaign(options?: PaidMutationOptions<Awaited<ReturnType<typeof api.createCampaign>>, CreateCampaignInput>) {
  return usePaidMutation((input: CreateCampaignInput) => api.createCampaign(input), noInvalidate, options);
}

type DraftResult = Awaited<ReturnType<typeof api.approveDraft>>;

const invalidateOutreach = (client: QueryClient, data: DraftResult | undefined) => {
  void client.invalidateQueries({
    predicate: (query) => query.queryKey.includes("outreach"),
  });
  if (data) void client.invalidateQueries({ queryKey: ["switchboard", "campaign"] });
};

export function useApproveDraft(options?: PaidMutationOptions<DraftResult, string>) {
  return usePaidMutation((draftId: string) => api.approveDraft(draftId), invalidateOutreach, options);
}

export function useRejectDraft(options?: PaidMutationOptions<DraftResult, string>) {
  return usePaidMutation((draftId: string) => api.rejectDraft(draftId), invalidateOutreach, options);
}

export function usePatchDraft(
  options?: PaidMutationOptions<DraftResult, { draftId: string; patch: DraftPatch }>,
) {
  return usePaidMutation(
    ({ draftId, patch }: { draftId: string; patch: DraftPatch }) => api.patchDraft(draftId, patch),
    invalidateOutreach,
    options,
  );
}

export function useTopup(
  options?: PaidMutationOptions<Awaited<ReturnType<typeof api.topup>>, string>,
) {
  return usePaidMutation((packId: string) => api.topup(packId), noInvalidate, options);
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
    let lastInvalidate = 0;
    let trailing: ReturnType<typeof setTimeout> | null = null;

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
          if (isPaymentEvent(event)) payment.open(event.payment);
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
    };
  }, [campaignId, client]);

  return stream.id === campaignId ? stream.state : INITIAL_STREAM;
}
