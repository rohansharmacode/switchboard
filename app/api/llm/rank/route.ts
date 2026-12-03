import { z } from "zod";
import { handleLlmPost } from "@/lib/llm/route";
import { candidateSchema, rankCompetitors } from "@/lib/llm/tasks";

// Runs on the Node.js runtime, the default. The "runtime" segment config is not
// allowed with cacheComponents, so it is not set here.
export const maxDuration = 300;

const input = z.object({
  product_page_text: z.string().min(1).max(100_000),
  candidates: z.array(candidateSchema).min(1).max(50),
});

export function POST(req: Request) {
  return handleLlmPost(req, input, (b) => rankCompetitors(b.product_page_text, b.candidates));
}
