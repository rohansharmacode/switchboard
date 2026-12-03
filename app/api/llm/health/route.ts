import { connection } from "next/server";
import { llmConfig } from "@/lib/llm/verda";

// Runs on the Node.js runtime, the default. The "runtime" segment config is not
// allowed with cacheComponents, so it is not set here.

// Reports config only. Makes no network call and never returns the key.
export async function GET() {
  // Read env at request time, not at build time.
  await connection();
  const { configured, model, fallback } = llmConfig();
  return Response.json({ provider: "verda", configured, model, fallback });
}
