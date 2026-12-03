// Live implementation of SwitchboardApi. The only file in the app that calls fetch.
// Every response goes raw JSON -> adapter.ts -> Zod safeParse -> typed value.
import { z } from "zod";
import type { ProspectFilters, RunStreamHandlers, SwitchboardApi, Unsubscribe } from "./api";
import * as adapt from "./adapter";
import { ApiResponseError, PaymentRequiredError, SchemaMismatchError } from "./errors";
import {
  ApiError,
  Campaign,
  Competitor,
  Draft,
  Estimate,
  PaymentRequired,
  PriceList,
  Prospect,
  RunEvent,
  TopupResponse,
  Wallet,
  type CreateCampaignInput,
  type DraftPatch,
} from "./types";

// Reconnect delays for the run stream, in milliseconds. The last value repeats.
export const STREAM_BACKOFF_MS = [1000, 2000, 4000, 8000] as const;

// The run stream dropped. The client reconnects on its own after a backoff delay.
export class StreamDisconnectedError extends Error {
  readonly attempt: number;
  readonly retryInMs: number;
  constructor(attempt: number, retryInMs: number) {
    super("stream_disconnected");
    this.name = "StreamDisconnectedError";
    this.attempt = attempt;
    this.retryInMs = retryInMs;
  }
}

// Reconnect attempts in a row without a valid event before the stream gives up.
export const STREAM_MAX_ATTEMPTS = 6;

// The stream ended for good. "done": the final event arrived but failed the schema.
// "gave_up": STREAM_MAX_ATTEMPTS reconnects failed in a row (network or HTTP errors).
export class StreamClosedError extends Error {
  readonly reason: "done" | "gave_up";
  constructor(reason: "done" | "gave_up") {
    super(`stream_closed_${reason}`);
    this.name = "StreamClosedError";
    this.reason = reason;
  }
}

// The subset of EventSource that the client uses. Tests pass a fake.
export interface StreamSource {
  onopen: (() => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
  addEventListener?: (type: string, listener: (event: { data: string }) => void) => void;
  onerror: (() => void) | null;
  close(): void;
}
export type StreamSourceCtor = new (url: string) => StreamSource;

export interface LiveApiOptions {
  baseUrl?: () => string;
  fetch?: typeof fetch;
  EventSource?: StreamSourceCtor;
}

type Schema<T> = z.ZodType<T, z.ZodTypeDef, unknown>;

function issuePaths(error: z.ZodError): string[] {
  return error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
}

// Validates an adapted value. On mismatch it logs the endpoint and issue paths and throws.
export function parseResponse<T>(endpoint: string, schema: Schema<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = issuePaths(result.error);
  console.error(`[api] schema mismatch on ${endpoint}`, issues);
  throw new SchemaMismatchError(endpoint, issues);
}

const enc = encodeURIComponent;

export function createLiveApi(options: LiveApiOptions = {}): SwitchboardApi {
  const baseUrl = options.baseUrl ?? (() => process.env.NEXT_PUBLIC_API_BASE_URL ?? "");
  // An empty or unset base URL means the backend serves /api on the same origin: use relative paths.
  const url = (path: string) => `${baseUrl().trim().replace(/\/+$/, "")}${path}`;

  async function request<T>(
    method: "GET" | "POST" | "PATCH",
    path: string,
    endpoint: string,
    schema: Schema<T>,
    adapter: (raw: unknown) => unknown,
    body?: unknown,
  ): Promise<T> {
    const fetchImpl = options.fetch ?? fetch;
    const target = url(path);
    let res: Response;
    try {
      res = await fetchImpl(target, {
        method,
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      throw new ApiResponseError(0, "network_error", error instanceof Error ? error.message : undefined);
    }

    const text = await res.text();
    let raw: unknown = null;
    if (text) {
      try {
        raw = JSON.parse(text);
      } catch {
        if (res.ok) {
          console.error(`[api] invalid JSON on ${endpoint}`);
          throw new SchemaMismatchError(endpoint, ["(root): invalid JSON"]);
        }
      }
    }

    if (res.status === 402) {
      const payment = parseResponse(endpoint, PaymentRequired, adapt.adaptPaymentRequired(raw));
      throw new PaymentRequiredError(payment);
    }
    if (!res.ok) {
      const parsed = ApiError.safeParse(adapt.adaptApiError(raw));
      if (parsed.success) throw new ApiResponseError(res.status, parsed.data.error, parsed.data.message);
      throw new ApiResponseError(res.status, `http_${res.status}`);
    }
    return parseResponse(endpoint, schema, adapter(raw));
  }

  function subscribeRun(
    campaignId: string,
    handlers: RunStreamHandlers,
    lastEventId?: string,
  ): Unsubscribe {
    const Source =
      options.EventSource ?? (globalThis.EventSource as unknown as StreamSourceCtor | undefined);
    if (!Source) throw new Error("EventSource is not available in this environment");

    const endpoint = "SSE /api/campaigns/:id/events";
    const seen = new Set<string>();
    let lastId = lastEventId;
    let closed = false;
    let attempt = 0;
    let source: StreamSource | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const streamUrl = (query: string) => url(`/api/campaigns/${enc(campaignId)}/events${query}`);

    const connect = () => {
      if (closed) return;
      // EventSource cannot set Last-Event-ID on a new connection, so it goes in the query.
      const query = lastId ? `?last_event_id=${enc(lastId)}` : "";
      const current = new Source(streamUrl(query));
      source = current;

      // attempt resets on the first valid event, not on open: a server that accepts and then
      // drops at once still counts towards STREAM_MAX_ATTEMPTS.
      current.onopen = () => {
        handlers.onOpen?.();
      };

      const handleMessage = (message: { data: string }) => {
        let raw: unknown;
        try {
          raw = JSON.parse(message.data);
        } catch {
          console.error(`[api] invalid JSON on ${endpoint}`);
          handlers.onError?.(new SchemaMismatchError(endpoint, ["(root): invalid JSON"]));
          return;
        }
        let event: RunEvent;
        try {
          event = parseResponse(endpoint, RunEvent, adapt.adaptRunEvent(raw));
        } catch (error) {
          // Skip the bad event but move past it, so a resume does not replay it.
          const loose = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
          if (typeof loose.id === "string") lastId = loose.id;
          handlers.onError?.(error);
          if (loose.stage === "done") {
            closed = true;
            current.close();
            handlers.onError?.(new StreamClosedError("done"));
          }
          return;
        }
        attempt = 0;
        if (seen.has(event.id)) return;
        seen.add(event.id);
        lastId = event.id;
        handlers.onEvent(event);
        if (event.stage === "done") {
          closed = true;
          current.close();
        }
      };

      if (current.addEventListener) {
        for (const type of ["step", "counters", "trigger", "prospect", "offer", "payment_required", "paid", "error", "done", "search", "fetch", "timemachine_snapshot", "builtwith_lookup", "builtwith_change_lookup", "evidence_search", "llm_step"]) {
          current.addEventListener(type, handleMessage);
        }
      } else {
        current.onmessage = handleMessage;
      }

      current.onerror = () => {
        current.close();
        if (closed || source !== current) return;
        if (attempt >= STREAM_MAX_ATTEMPTS) {
          closed = true;
          handlers.onError?.(new StreamClosedError("gave_up"));
          return;
        }
        const delay = STREAM_BACKOFF_MS[Math.min(attempt, STREAM_BACKOFF_MS.length - 1)];
        attempt += 1;
        handlers.onError?.(new StreamDisconnectedError(attempt, delay));
        timer = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      source?.close();
    };
  }

  return {
    createCampaign: (input: CreateCampaignInput) =>
      request("POST", "/api/campaigns", "POST /api/campaigns", Campaign, adapt.adaptCampaign, input),
    // Contract Q2: estimate before the campaign exists uses the create body.
    estimate: (input: CreateCampaignInput) =>
      request(
        "POST",
        "/api/campaigns/estimate",
        "POST /api/campaigns/estimate",
        Estimate,
        adapt.adaptEstimate,
        input,
      ),
    listCampaigns: () =>
      request("GET", "/api/campaigns?limit=100", "GET /api/campaigns", z.array(Campaign), adapt.adaptCampaigns),
    rerunCampaign: (id: string) =>
      request("POST", `/api/campaigns/${enc(id)}/rerun`, "POST /api/campaigns/:id/rerun", Campaign, adapt.adaptCampaign),
    getCampaign: (id: string) =>
      request("GET", `/api/campaigns/${enc(id)}`, "GET /api/campaigns/:id", Campaign, adapt.adaptCampaign),
    getCompetitors: (campaignId: string) =>
      request(
        "GET",
        `/api/campaigns/${enc(campaignId)}/competitors`,
        "GET /api/campaigns/:id/competitors",
        z.array(Competitor),
        adapt.adaptCompetitors,
      ),
    getProspects: (campaignId: string, filters?: ProspectFilters) => {
      const params = new URLSearchParams();
      if (filters?.competitor) params.set("competitor", filters.competitor);
      if (filters?.min_score !== undefined) params.set("min_score", String(filters.min_score));
      const query = params.toString();
      return request(
        "GET",
        `/api/campaigns/${enc(campaignId)}/prospects${query ? `?${query}` : ""}`,
        "GET /api/campaigns/:id/prospects",
        z.array(Prospect),
        adapt.adaptProspects,
      );
    },
    getOutreach: (campaignId: string) =>
      request(
        "GET",
        `/api/campaigns/${enc(campaignId)}/outreach`,
        "GET /api/campaigns/:id/outreach",
        z.array(Draft),
        adapt.adaptOutreach,
      ),
    approveDraft: (draftId: string) =>
      request(
        "POST",
        `/api/outreach/${enc(draftId)}/approve`,
        "POST /api/outreach/:id/approve",
        Draft,
        adapt.adaptDraft,
      ),
    rejectDraft: (draftId: string) =>
      request(
        "POST",
        `/api/outreach/${enc(draftId)}/reject`,
        "POST /api/outreach/:id/reject",
        Draft,
        adapt.adaptDraft,
      ),
    patchDraft: (draftId: string, patch: DraftPatch) =>
      request(
        "PATCH",
        `/api/outreach/${enc(draftId)}`,
        "PATCH /api/outreach/:id",
        Draft,
        adapt.adaptDraft,
        patch,
      ),
    getWallet: () => request("GET", "/api/wallet", "GET /api/wallet", Wallet, adapt.adaptWallet),
    topup: (packId: string) =>
      request(
        "POST",
        "/api/wallet/topup",
        "POST /api/wallet/topup",
        TopupResponse,
        adapt.adaptTopup,
        { pack_id: packId },
      ),
    getPricing: () => request("GET", "/api/pricing", "GET /api/pricing", PriceList, adapt.adaptPricing),
    subscribeRun,
  };
}

export const liveApi: SwitchboardApi = createLiveApi();
