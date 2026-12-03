// One tiny live call to Verda, used by GET /api/llm/health?probe=<secret>.
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import {
  LlmError,
  LlmNotConfiguredError,
  callTool,
  createVerdaClient,
  type LlmMeta,
  type VerdaClient,
} from "./verda";

export type ProbeResult = { ok: true; meta: LlmMeta } | { ok: false; error: string };

const echoTool: Anthropic.Tool = {
  name: "echo",
  description: "Echo back a status flag.",
  input_schema: {
    type: "object",
    properties: { ok: { type: "boolean" } },
    required: ["ok"],
  },
};

/** One call on the primary model only: no fallback, no retry, max_tokens 1024. */
export async function runProbe(client?: VerdaClient): Promise<ProbeResult> {
  try {
    const res = await callTool({
      system: "You are a health check.",
      user: "Call echo with ok set to true.",
      tool: echoTool,
      schema: z.object({ ok: z.boolean() }),
      client: client ?? createVerdaClient(),
      maxTokens: 1024,
      useFallback: false,
      attempts: 1,
    });
    if (!res.data.ok) return { ok: false, error: "bad_tool_output" };
    return { ok: true, meta: res.meta };
  } catch (err) {
    if (err instanceof LlmNotConfiguredError) return { ok: false, error: "llm_not_configured" };
    if (err instanceof LlmError) return { ok: false, error: err.code };
    return { ok: false, error: "unknown_error" };
  }
}
