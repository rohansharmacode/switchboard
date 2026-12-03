# Verda swap: Switchboard LLM steps on Verda Inference

For: the Switchboard backend. Status: proposal, 3 Dec 2026. No fine-tuning. Use a stock open model on Verda's hosted inference API.

## TL;DR

1. Keep the Anthropic SDK. Change two settings: base URL `https://inference.verda.com` and API key `VERDA_API_KEY`.
2. Model: `deepseek-4-1-flash-1017` with thinking off. Fallback: `glm-5-4`.
3. Stream every call. Verda cuts non-streamed requests at 60 s.
4. Optional, for the Verda track: run the backend itself on a Verda CPU instance. Do not run a model on CPU.

## 1. Settings

| Name | Value | Note |
| --- | --- | --- |
| `VERDA_API_KEY` | inference API key from console.verda.com > Keys | Secret. Never commit. Use an inference key, not a Cloud API credential. |
| `VERDA_BASE_URL` | `https://inference.verda.com` | No `/v1` for the Anthropic SDK. The OpenAI SDK needs `https://inference.verda.com/v1`. |
| `LLM_MODEL` | `deepseek-4-1-flash-1017` | Primary |
| `LLM_FALLBACK_MODEL` | `glm-5-4` | On 429, 5xx or timeout |

The same key works for both wire formats (Anthropic Messages and OpenAI Chat Completions). Each model must be enabled for the project in the console, or the call returns 403 `subscription_required`. The project needs a balance of at least 1 USD to enable a model; inference pauses with 402 when the balance runs low.

## 2. Minimal call (Node, Anthropic SDK)

This is the pattern Groundhog runs in production (`lib/anthropic-model.ts`, `verdaModel`).

```ts
import Anthropic from "@anthropic-ai/sdk";

const verda = new Anthropic({
  baseURL: process.env.VERDA_BASE_URL ?? "https://inference.verda.com",
  apiKey: process.env.VERDA_API_KEY,
  timeout: 150_000,
  maxRetries: 0,
});

const t0 = Date.now();
const msg = await verda.messages
  .stream({
    model: process.env.LLM_MODEL ?? "deepseek-4-1-flash-1017",
    max_tokens: 8192,
    thinking: { type: "disabled" }, // DeepSeek Flash only. Omit for GLM (it always reasons).
    system: "You rank competitors for a B2B product. Answer with the rank_competitors tool.",
    messages: [{ role: "user", content: productPageText }],
    tools: [rankTool],
    tool_choice: { type: "auto" },
  })
  .finalMessage();
const latencyMs = Date.now() - t0;
// msg.usage.input_tokens, msg.usage.output_tokens, msg.usage.cache_read_input_tokens
```

Plain HTTP, same thing:

```bash
curl -X POST "https://inference.verda.com/v1/messages" \
  -H "x-api-key: $VERDA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"deepseek-4-1-flash-1017","max_tokens":2048,"thinking":{"type":"disabled"},"stream":true,
       "messages":[{"role":"user","content":"Say hello in one word."}]}'
```

If the backend already uses the OpenAI SDK: `baseURL: "https://inference.verda.com/v1"`, same key, `/v1/chat/completions`, `stream: true` with `stream_options: { include_usage: true }`.

## 3. Which model

| Model id | Price per 1M tokens in / out (Verda, 3 Dec) | Thinking | Use |
| --- | --- | --- | --- |
| `deepseek-4-1-flash-1017` | 0.075 / 0.30 USD | Can be turned off | Primary. Fast, very cheap, tool calling supported. |
| `glm-5-4` | 0.98 / 3.08 USD | Always on | Fallback, or for outreach drafts if Flash quality is weak. Slow. |
| `kimi-k3-1-pro` | 1.90 / 9.50 USD | Optional | Skip. Highest price, no gain for these steps. |

Prices are promo prices on verda.com/inference today (GLM -30%, DeepSeek -75%, Kimi -5%). Check the console before quoting them on stage.

Cost estimate (not measured): one LLM step with 6k tokens in and 800 out costs about 0.0007 USD on DeepSeek Flash and about 0.0084 USD on GLM 5.4.

## 4. Caveats (from Verda docs and Groundhog)

- **Stream everything.** Non-streamed requests time out at 60 s; streamed ones can run 20 minutes. Groundhog GLM 5.4 calls timed out at 60 s in production until we switched to streaming (Groundhog PR #17). Timed-out requests are not billed.
- **Thinking is on by default** on reasoning models, unlike Anthropic. `max_tokens` caps thinking plus answer. If thinking eats it all, there is no `text` block and `stop_reason` is `max_tokens`. Use `max_tokens: 8192`, and turn thinking off on DeepSeek Flash.
- **Skip thinking blocks** when reading output. Read only `text` and `tool_use` blocks.
- **Tools:** your own tools work. Anthropic server tools (web search, code execution) and `mcp_servers` return 400. Keenable stays the search tool.
- **Forced tool_choice:** Groundhog does not force `tool_choice` on Verda models. It sends `auto` plus a text line ("Answer with the X tool"). Validate tool input with Zod and retry once on a bad shape.
- **JSON output:** `output_config` (Anthropic) and `response_format` (OpenAI) are accepted on models that list structured output on their model page. A tool with an `input_schema` is the safer path today.
- **Prompt caching is automatic.** `cache_control` is accepted and ignored. Put the fixed system prompt first so repeat calls hit the cache (cached input is about 5x cheaper on GLM).
- **Not served:** message batches, embeddings. They return 404 `endpoint_not_supported`.
- **Errors** use the Anthropic format. 429 `rate_limit_error`: wait for `Retry-After`. 503/529: back off, then use the fallback model.
- **Preview service:** no SLA yet; per-project requests-per-minute and tokens-per-minute limits apply.

## 5. Evidence from Groundhog

Groundhog has the three Verda models wired (PRs #14, #16, #17, #22). Measured so far:

- **DeepSeek V4.1 Flash on Verda finished a full run:** 20 forecasting questions through Groundhog's multi-turn tool-calling agent loop (web search, page reads, forecast tool). Brier 0.199 against the market's 0.173, 112 Groundhog credits. This is evidence that DeepSeek on Verda handles a real agent loop with our own tools. The run is flagged "contaminated" on Groundhog's leaderboard (the model was released after the question cutoff), so it does not show on the public ranking. That flag is about forecasting fairness and does not matter for Switchboard.
- **GLM 5.4:** single calls exceeded 60 s on forecasting prompts until we streamed them.
- **No per-call latency numbers** were recorded. Measure Switchboard's own (see section 7) and quote those.

## 6. Hosting: backend on a Verda CPU instance (optional)

Yes, this exists and it helps the Verda story ("the whole stack runs on Verda").

- Product: Verda CPU instances, AMD EPYC Turin or Rome/Milan, dedicated cores, 0.012 USD per vCPU-hour on demand. Smallest size is 4 vCPU, about 0.05 USD/hour, about 35 USD/month. Deploy from console.verda.com > Deploy instance, SSH key login.
- Run the Node backend there (Docker or `node` + `pm2`), behind Caddy for HTTPS. Set `VERDA_API_KEY` as an env var on the box. LLM calls go from the instance to `inference.verda.com`.
- Do **not** run an open model on the CPU instance. It would be far too slow. The hosted inference API is the model.
- Risk: setup time before 18:00 Helsinki (DNS, TLS, CORS for the Vercel frontend). If time is short, keep the backend where it is; the data claim in section 8 still holds for the LLM calls.

## 7. What Switchboard should show to score on the Verda track

The bounty is a separate prize (top 3 share 10,000 EUR). The rules give no rubric beyond "bounty"; the entry needs a short process doc (idea to prototype, why Verda) linked in Discord. Make Verda visible and measured:

1. **Visible label.** "LLM: DeepSeek V4.1 Flash on Verda (Germany, EU)" in the app shell and on every `llm` event in the run timeline.
2. **Per-call numbers.** Each `llm` event carries model, latency, tokens and cost. The run summary shows LLM calls, total LLM cost in USD and median latency.
3. **Privacy line** on the start screen and wallet: the claim in section 8, with a link to trust.verda.com/faq.
4. **Cost comparison** in the ROI panel: actual Verda LLM cost per campaign next to the same tokens at a closed-model price. Label it "estimate" for the closed side.
5. **Process doc** for Discord: why open models on Verda (data never leaves Verda, never trains a model, low price per token), what we measured, one screenshot.

### Backend contract additions (proposal for the frontend)

On run events where `source: "llm"`, add:

```json
"llm": { "provider": "verda", "model": "deepseek-4-1-flash-1017", "region": "DE",
         "latency_ms": 2140, "input_tokens": 5890, "output_tokens": 742,
         "cache_read_tokens": 4100, "cost_usd": "0.000664" }
```

In `counters`, add `llm_calls` and `llm_cost_usd`. Credits stay the billing unit for the customer; `cost_usd` is our internal cost and powers the margin and ROI view.

## 8. Pitch claim (accurate, with sources)

> "Switchboard's AI runs on open models served by Verda in Germany. Your prompts and outputs are not stored and are never used to train a model, and no data goes to the model maker."

Sources:
- trust.verda.com/faq: "Verda inference is provided from Germany (Europe)." "Prompts and outputs are not stored, and they are not used for training." "No request data is sent to the model developer or to any other third party." "Verda does not engage sub-processors for inference services."
- docs.verda.com/inference: "Models run on Verda GPUs in our datacenters in Europe."

Do not say "nothing is logged": Verda keeps operational metadata (timestamps, IP, status, token counts) for 60 to 90 days, and request context sits in an in-memory cache for up to 2 hours. Do not say "Finland" for inference: Verda's HQ and some data centers are in Finland, but the Trust Center says inference runs from Germany. If the backend itself is not on Verda, say "our AI calls" stay on Verda, not "all customer data".

## 9. Live check

`GET /api/llm/health` shows whether the Verda key and route secret are set. `GET /api/llm/health?probe=<LLM_ROUTE_SECRET>` makes one real call to the primary model and returns its latency, tokens and cost. POST routes need the header `x-switchboard-key: <LLM_ROUTE_SECRET>`.
