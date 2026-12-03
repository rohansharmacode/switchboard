// Server-side LLM client for open models on Verda Inference.
// Verda speaks the Anthropic Messages API, so we use the Anthropic SDK with a
// different base URL and key. Never import this file from a client component.
import Anthropic, { APIConnectionTimeoutError, APIError } from "@anthropic-ai/sdk";
import type { ZodType } from "zod";

export const VERDA_BASE_URL = "https://inference.verda.com";
export const DEFAULT_MODEL = "deepseek-4-1-flash-1017";
export const DEFAULT_FALLBACK_MODEL = "glm-5-4";
export const MAX_TOKENS = 8192;
const TIMEOUT_MS = 150_000;

// Price in micro-USD per 1M tokens (Verda list price, 3 Dec 2026).
const PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  "deepseek-4-1-flash-1017": { input: 75_000, output: 300_000, cacheRead: 3_000 },
  "glm-5-4": { input: 980_000, output: 3_080_000, cacheRead: 182_000 },
};

export type LlmMeta = {
  provider: "verda";
  model: string;
  region: "DE";
  latency_ms: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  // Null when we have no price for the model (for example an env override).
  cost_usd: string | null;
};

type Usage = { input_tokens: number; output_tokens: number; cache_read_tokens: number };

export type LlmResult<T> = { data: T; meta: LlmMeta };

/** The only part of the SDK client we use. Tests pass a fake. */
export type VerdaClient = {
  messages: {
    stream(params: Anthropic.MessageStreamParams): {
      finalMessage(): Promise<Anthropic.Message>;
    };
  };
};

export class LlmNotConfiguredError extends Error {
  constructor() {
    super("VERDA_API_KEY is not set");
    this.name = "LlmNotConfiguredError";
  }
}

export class LlmError extends Error {
  constructor(
    readonly code: "model_failed" | "bad_tool_output",
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "LlmError";
  }
}

export function llmConfig() {
  return {
    configured: Boolean(process.env.VERDA_API_KEY),
    model: process.env.LLM_MODEL || DEFAULT_MODEL,
    fallback: process.env.LLM_FALLBACK_MODEL || DEFAULT_FALLBACK_MODEL,
  };
}

/**
 * Build the SDK client for Verda. Verda expects the key in x-api-key, so we
 * send it there and drop the Authorization header the SDK would add.
 * Passing apiKey also stops the SDK from reading any Anthropic credential
 * from the environment or a local profile.
 */
export function createVerdaClient(
  apiKey = process.env.VERDA_API_KEY,
  options: { fetch?: typeof fetch } = {},
): VerdaClient {
  if (!apiKey) throw new LlmNotConfiguredError();
  return new Anthropic({
    baseURL: VERDA_BASE_URL,
    apiKey,
    timeout: TIMEOUT_MS,
    maxRetries: 0,
    defaultHeaders: {
      "x-api-key": apiKey,
      Authorization: null,
      "anthropic-version": "2023-06-01",
    },
    fetch: options.fetch,
  });
}

/** Cost in whole micro-USD with integer math, rounded half up. Null if the model has no price. */
export function costMicroUsd(model: string, usage: Usage): number | null {
  const price = PRICES[model];
  if (!price) return null;
  // Anthropic usage semantics: input_tokens excludes cache reads, which arrive
  // separately in cache_read_input_tokens. So each count gets its own price
  // and nothing is counted twice.
  const scaled =
    usage.input_tokens * price.input +
    usage.cache_read_tokens * price.cacheRead +
    usage.output_tokens * price.output;
  const rem = scaled % 1_000_000;
  return (scaled - rem) / 1_000_000 + (rem >= 500_000 ? 1 : 0);
}

/** Micro-USD as a USD string with 6 decimals, for example 664 -> "0.000664". */
export function formatMicroUsd(micro: number): string {
  return `${Math.floor(micro / 1_000_000)}.${String(micro % 1_000_000).padStart(6, "0")}`;
}

function shouldFallBack(err: unknown): boolean {
  if (err instanceof APIConnectionTimeoutError) return true;
  if (!(err instanceof APIError)) return false;
  const status = err.status;
  if (status === 429 || (status !== undefined && status >= 500)) return true;
  // Errors sent inside an open stream carry no HTTP status.
  const type = (err.error as { error?: { type?: string } } | undefined)?.error?.type;
  return type === "overloaded_error" || type === "rate_limit_error" || type === "api_error";
}

async function streamOnce(
  client: VerdaClient,
  model: string,
  system: string,
  user: string,
  tool: Anthropic.Tool,
  maxTokens: number,
): Promise<Anthropic.Message> {
  const params: Anthropic.MessageStreamParams = {
    model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content: user }],
    tools: [tool],
    tool_choice: { type: "auto" },
  };
  // DeepSeek Flash can turn thinking off. GLM always reasons, so we send nothing.
  if (model.startsWith("deepseek")) params.thinking = { type: "disabled" };
  // Verda cuts non-streamed requests at 60 s, so always stream.
  return client.messages.stream(params).finalMessage();
}

type CallOptions = { maxTokens: number; useFallback: boolean };

/** One model call with fallback. Returns the message and the model that answered. */
async function callWithFallback(
  client: VerdaClient,
  system: string,
  user: string,
  tool: Anthropic.Tool,
  opts: CallOptions,
): Promise<{ message: Anthropic.Message; model: string }> {
  const { model, fallback } = llmConfig();
  try {
    return { message: await streamOnce(client, model, system, user, tool, opts.maxTokens), model };
  } catch (err) {
    if (!opts.useFallback || !shouldFallBack(err) || fallback === model) {
      throw new LlmError("model_failed", `Verda call failed on ${model}`, { cause: err });
    }
    console.warn(`[llm] ${model} failed (${describe(err)}), trying ${fallback}`);
    try {
      return {
        message: await streamOnce(client, fallback, system, user, tool, opts.maxTokens),
        model: fallback,
      };
    } catch (err2) {
      throw new LlmError("model_failed", `Verda call failed on ${model} and ${fallback}`, {
        cause: err2,
      });
    }
  }
}

function describe(err: unknown): string {
  if (err instanceof APIError) return `status ${err.status ?? "stream"}`;
  return err instanceof Error ? err.name : "unknown error";
}

/**
 * Ask the model to answer by calling one tool, and validate the tool input
 * with zod. On a missing or bad tool call, retry once, then throw LlmError.
 * Meta counts tokens and cost across every call made, including the retry.
 * Defaults: max_tokens 8192, fallback on, 2 attempts. The health probe turns
 * these down to make exactly one small call on the primary model.
 */
export async function callTool<T>(opts: {
  system: string;
  user: string;
  tool: Anthropic.Tool;
  schema: ZodType<T>;
  client?: VerdaClient;
  maxTokens?: number;
  useFallback?: boolean;
  attempts?: number;
}): Promise<LlmResult<T>> {
  const client = opts.client ?? createVerdaClient();
  const callOpts: CallOptions = {
    maxTokens: opts.maxTokens ?? MAX_TOKENS,
    useFallback: opts.useFallback ?? true,
  };
  const attempts = opts.attempts ?? 2;
  const system = `${opts.system}\nAnswer only by calling the ${opts.tool.name} tool.`;
  const usage: Usage = { input_tokens: 0, output_tokens: 0, cache_read_tokens: 0 };
  let costMicro: number | null = 0;
  const t0 = Date.now();
  let lastProblem = "";

  for (let attempt = 0; attempt < attempts; attempt++) {
    const { message, model } = await callWithFallback(client, system, opts.user, opts.tool, callOpts);
    const callUsage = {
      input_tokens: message.usage?.input_tokens ?? 0,
      output_tokens: message.usage?.output_tokens ?? 0,
      cache_read_tokens: message.usage?.cache_read_input_tokens ?? 0,
    };
    usage.input_tokens += callUsage.input_tokens;
    usage.output_tokens += callUsage.output_tokens;
    usage.cache_read_tokens += callUsage.cache_read_tokens;
    const callCost = costMicroUsd(model, callUsage);
    costMicro = costMicro === null || callCost === null ? null : costMicro + callCost;

    // Read only tool_use blocks. Thinking and text blocks are skipped.
    const block = message.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === opts.tool.name,
    );
    if (!block) {
      lastProblem = `no ${opts.tool.name} call (stop_reason ${message.stop_reason})`;
    } else {
      const parsed = opts.schema.safeParse(block.input);
      if (parsed.success) {
        return {
          data: parsed.data,
          meta: {
            provider: "verda",
            model,
            region: "DE",
            latency_ms: Date.now() - t0,
            ...usage,
            cost_usd: costMicro === null ? null : formatMicroUsd(costMicro),
          },
        };
      }
      lastProblem = `bad ${opts.tool.name} input at ${parsed.error.issues
        .map((i) => i.path.join(".") || "(root)")
        .join(", ")}`;
    }
    console.warn(`[llm] attempt ${attempt + 1} on ${model}: ${lastProblem}`);
  }
  throw new LlmError("bad_tool_output", lastProblem);
}
