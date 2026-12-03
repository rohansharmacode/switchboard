import { z } from "zod";
import { handleLlmPost } from "@/lib/llm/route";
import {
  CHANNELS,
  draftOutreach,
  evidenceSchema,
  outreachTriggerSchema,
  prospectSchema,
} from "@/lib/llm/tasks";

// Runs on the Node.js runtime, the default. The "runtime" segment config is not
// allowed with cacheComponents, so it is not set here.
export const maxDuration = 300;

const input = z.object({
  prospect: prospectSchema,
  trigger: outreachTriggerSchema,
  evidence: evidenceSchema,
  channel: z.enum(CHANNELS).optional(),
});

export function POST(req: Request) {
  return handleLlmPost(req, input, (b) =>
    draftOutreach(b.prospect, b.trigger, b.evidence, b.channel),
  );
}
