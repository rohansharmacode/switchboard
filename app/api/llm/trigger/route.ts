import { z } from "zod";
import { handleLlmPost } from "@/lib/llm/route";
import { extractTrigger } from "@/lib/llm/tasks";

// Runs on the Node.js runtime, the default. The "runtime" segment config is not
// allowed with cacheComponents, so it is not set here.
export const maxDuration = 300;

const input = z.object({
  before_text: z.string().min(1).max(100_000),
  after_text: z.string().min(1).max(100_000),
  url: z.string().url(),
});

export function POST(req: Request) {
  return handleLlmPost(req, input, (b) => extractTrigger(b.before_text, b.after_text, b.url));
}
