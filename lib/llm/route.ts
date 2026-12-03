// Shared POST handling for the /api/llm routes.
import { createHash, timingSafeEqual } from "node:crypto";
import type { z } from "zod";
import { LlmError, LlmNotConfiguredError, llmConfig, type LlmResult } from "./verda";

export const AUTH_HEADER = "x-switchboard-key";

/** True when LLM_ROUTE_SECRET is set, so POST routes check the shared secret. */
export function routeAuthEnabled(): boolean {
  return Boolean(process.env.LLM_ROUTE_SECRET);
}

// Hash both sides so the compare runs on equal-length buffers and its time
// does not depend on the secret.
export function sameSecret(given: string, secret: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

/** Null when the request may go on, else the error response. */
function checkAuth(req: Request): Response | null {
  const secret = process.env.LLM_ROUTE_SECRET;
  if (!secret) {
    // No secret: open in development and tests, closed in production.
    if (process.env.NODE_ENV === "production") {
      return Response.json({ error: "llm_not_configured" }, { status: 503 });
    }
    return null;
  }
  const given = req.headers.get(AUTH_HEADER);
  if (!given || !sameSecret(given, secret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

export async function handleLlmPost<I, T>(
  req: Request,
  input: z.ZodType<I, z.ZodTypeDef, unknown>,
  run: (body: I) => Promise<LlmResult<T>>,
): Promise<Response> {
  const denied = checkAuth(req);
  if (denied) return denied;
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = input.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: "invalid_input", issues: parsed.error.issues }, { status: 400 });
  }
  if (!llmConfig().configured) {
    return Response.json({ error: "llm_not_configured" }, { status: 503 });
  }
  try {
    const { data, meta } = await run(parsed.data);
    return Response.json({ result: data, llm: meta });
  } catch (err) {
    if (err instanceof LlmNotConfiguredError) {
      return Response.json({ error: "llm_not_configured" }, { status: 503 });
    }
    if (err instanceof LlmError) {
      console.error(`[llm] ${new URL(req.url).pathname}: ${err.code}: ${err.message}`);
      return Response.json({ error: err.code }, { status: 502 });
    }
    throw err;
  }
}
