// Shared POST handling for the /api/llm routes.
import type { z } from "zod";
import { LlmError, LlmNotConfiguredError, llmConfig, type LlmResult } from "./verda";

export async function handleLlmPost<I, T>(
  req: Request,
  input: z.ZodType<I, z.ZodTypeDef, unknown>,
  run: (body: I) => Promise<LlmResult<T>>,
): Promise<Response> {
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
