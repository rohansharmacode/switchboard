import { connection } from "next/server";
import { runProbe, type ProbeResult } from "@/lib/llm/probe";
import { routeAuthEnabled, sameSecret } from "@/lib/llm/route";
import { llmConfig } from "@/lib/llm/verda";

// Runs on the Node.js runtime, the default. The "runtime" segment config is not
// allowed with cacheComponents, so it is not set here.
export const maxDuration = 300;

// Public. Reports config and never returns a secret. auth tells callers whether
// the POST routes need the x-switchboard-key header.
// With ?probe=<LLM_ROUTE_SECRET> and VERDA_API_KEY set, it also makes one small
// live call to Verda and adds the result as probe. A wrong or missing probe
// value gives the normal answer with no probe and no network call.
export async function GET(req: Request) {
  // Read env at request time, not at build time.
  await connection();
  const { configured, model, fallback } = llmConfig();
  const body: Record<string, unknown> = {
    provider: "verda",
    configured,
    model,
    fallback,
    auth: routeAuthEnabled(),
  };

  const given = new URL(req.url).searchParams.get("probe");
  const secret = process.env.LLM_ROUTE_SECRET;
  if (given && secret && configured && sameSecret(given, secret)) {
    const probe: ProbeResult = await runProbe();
    body.probe = probe;
  }
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
