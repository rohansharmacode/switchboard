// The three AI steps Switchboard runs on Verda. Shapes follow docs/API_CONTRACT.md.
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { callTool, type LlmResult, type VerdaClient } from "./verda";

export const TRIGGER_TYPES = ["price_increase", "limit_cut", "feature_removed", "terms_change"] as const;
export const CHANNELS = ["email", "linkedin"] as const;

// ---------- rankCompetitors ----------

export const candidateSchema = z.object({
  name: z.string().min(1).max(200),
  domain: z.string().min(1).max(253),
});
export type Candidate = z.infer<typeof candidateSchema>;

const rankedSchema = z.object({
  competitors: z
    .array(z.object({ name: z.string().min(1), domain: z.string().min(1), reason: z.string().min(1) }))
    .min(1),
});
export type RankedCompetitor = z.infer<typeof rankedSchema>["competitors"][number];

const rankTool: Anthropic.Tool = {
  name: "rank_competitors",
  description: "Return the candidates that compete with the product, most direct competitor first.",
  input_schema: {
    type: "object",
    properties: {
      competitors: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            domain: { type: "string", description: "Domain exactly as given in the candidate list" },
            reason: { type: "string", description: "One sentence on why it competes" },
          },
          required: ["name", "domain", "reason"],
        },
      },
    },
    required: ["competitors"],
  },
};

export async function rankCompetitors(
  productPageText: string,
  candidates: Candidate[],
  client?: VerdaClient,
): Promise<LlmResult<RankedCompetitor[]>> {
  const res = await callTool({
    system:
      "You rank competitors for a B2B product. Use only the candidates you are given. " +
      "Leave out candidates that do not compete with the product.",
    user:
      `Product page text:\n${productPageText}\n\nCandidates:\n` +
      candidates.map((c) => `- ${c.name} (${c.domain})`).join("\n"),
    tool: rankTool,
    schema: rankedSchema,
    client,
  });
  // Keep only candidates we passed in, once each. The model must not invent competitors.
  const allowed = new Map(candidates.map((c) => [normDomain(c.domain), c]));
  const seen = new Set<string>();
  const ranked: RankedCompetitor[] = [];
  for (const c of res.data.competitors) {
    const key = normDomain(c.domain);
    const source = allowed.get(key);
    if (!source || seen.has(key)) continue;
    seen.add(key);
    ranked.push({ name: source.name, domain: source.domain, reason: c.reason });
  }
  return { data: ranked, meta: res.meta };
}

function normDomain(d: string): string {
  return d
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
}

// ---------- extractTrigger ----------

const triggerToolSchema = z.discriminatedUnion("found", [
  z.object({ found: z.literal(false) }),
  z.object({
    found: z.literal(true),
    type: z.enum(TRIGGER_TYPES),
    magnitude_text: z.string().min(1),
    before_quote: z.string().min(1),
    after_quote: z.string().min(1),
  }),
]);

export type Trigger = {
  type: (typeof TRIGGER_TYPES)[number];
  magnitude_text: string;
  before_quote: string;
  after_quote: string;
  source_url: string;
};

const triggerTool: Anthropic.Tool = {
  name: "report_trigger",
  description:
    "Report whether the page change hurts customers. Set found to false when there is no such change.",
  input_schema: {
    type: "object",
    properties: {
      found: { type: "boolean" },
      type: { type: "string", enum: [...TRIGGER_TYPES] },
      magnitude_text: { type: "string", description: "Short plain summary, for example: Fee up from 0.5% to 0.7% (+40%)" },
      before_quote: { type: "string", description: "Exact text copied from the BEFORE page" },
      after_quote: { type: "string", description: "Exact text copied from the AFTER page" },
    },
    required: ["found"],
  },
};

/**
 * Find a price increase, limit cut, removed feature or terms change between two
 * snapshots of a page. Returns null when there is none, or when a quote is not
 * an exact substring of its snapshot (we never show invented evidence).
 */
export async function extractTrigger(
  beforeText: string,
  afterText: string,
  url: string,
  client?: VerdaClient,
): Promise<LlmResult<Trigger | null>> {
  const res = await callTool({
    system:
      "You compare two snapshots of a pricing or terms page. Report a change only if it makes the " +
      "product worse for customers. Quotes must be copied character for character from the snapshots.",
    user: `Page: ${url}\n\nBEFORE:\n${beforeText}\n\nAFTER:\n${afterText}`,
    tool: triggerTool,
    schema: triggerToolSchema,
    client,
  });
  const t = res.data;
  if (!t.found) return { data: null, meta: res.meta };
  const verbatim =
    beforeText.includes(t.before_quote) &&
    afterText.includes(t.after_quote) &&
    t.before_quote !== t.after_quote;
  if (!verbatim) {
    console.warn(`[llm] dropped trigger for ${url}: quote not found verbatim in the snapshot`);
    return { data: null, meta: res.meta };
  }
  return {
    data: {
      type: t.type,
      magnitude_text: t.magnitude_text,
      before_quote: t.before_quote,
      after_quote: t.after_quote,
      source_url: url,
    },
    meta: res.meta,
  };
}

// ---------- draftOutreach ----------

export const prospectSchema = z.object({
  company: z.string().min(1).max(200),
  domain: z.string().min(1).max(253),
  competitor_used: z.string().max(253).optional(),
  contact_name: z.string().max(200).optional(),
});
export const outreachTriggerSchema = z.object({
  type: z.enum(TRIGGER_TYPES),
  magnitude_text: z.string().min(1).max(500),
  source_url: z.string().url().optional(),
});
export const evidenceSchema = z.object({
  url: z.string().url(),
  quote: z.string().max(2000).optional(),
});

export type Draft = { channel: (typeof CHANNELS)[number]; subject: string; body: string };

const OPT_OUT = /opt[ -]?out|unsubscribe/i;

const draftTool: Anthropic.Tool = {
  name: "write_draft",
  description: "Write one short outreach message.",
  input_schema: {
    type: "object",
    properties: {
      subject: { type: "string" },
      body: { type: "string" },
    },
    required: ["subject", "body"],
  },
};

export async function draftOutreach(
  prospect: z.infer<typeof prospectSchema>,
  trigger: z.infer<typeof outreachTriggerSchema>,
  evidence: z.infer<typeof evidenceSchema>,
  channel: Draft["channel"] = "email",
  client?: VerdaClient,
): Promise<LlmResult<Draft>> {
  // The body must link the evidence and carry an opt-out line. A draft that
  // breaks either rule counts as a bad tool call, so callTool retries once.
  const schema = z.object({
    subject: z.string().min(1),
    body: z
      .string()
      .min(1)
      .refine((b) => b.includes(evidence.url), "body must include the evidence URL")
      .refine((b) => OPT_OUT.test(b), "body must include an opt-out line"),
  });
  const res = await callTool({
    system:
      "You write short, honest B2B outreach. Use only the facts given. Do not invent numbers, names or claims. " +
      `Write for ${channel}. Include the evidence URL exactly as given. ` +
      'End the body with this line: "Not relevant? Reply opt out and we will not contact you again."',
    user: JSON.stringify({ prospect, trigger, evidence }, null, 2),
    tool: draftTool,
    schema,
    client,
  });
  return { data: { channel, ...res.data }, meta: res.meta };
}
