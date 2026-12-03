import { connection } from "next/server";
import { routeAuthEnabled } from "@/lib/llm/route";
import { llmConfig } from "@/lib/llm/verda";

// Runs on the Node.js runtime, the default. The "runtime" segment config is not
// allowed with cacheComponents, so it is not set here.

// Public. Reports config only. Makes no network call and never returns a secret.
// auth tells callers whether the POST routes need the x-switchboard-key header.
export async function GET() {
  // Read env at request time, not at build time.
  await connection();
  const { configured, model, fallback } = llmConfig();
  return Response.json({ provider: "verda", configured, model, fallback, auth: routeAuthEnabled() });
}
