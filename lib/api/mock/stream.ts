// Simulated campaign run: about 25 s, debits from the price list, one 402 pause, resume after top-up.
import type { RunStreamHandlers, Unsubscribe } from "../api";
import { ApiResponseError } from "../errors";
import type { Counters, LlmCall, Roi, RunEvent, Source, Stage } from "../types";
import {
  canAfford,
  CampaignRecord,
  debit,
  getRecord,
  getTimeScale,
  nextEventId,
  onBalanceChange,
  paymentBody,
  priceOf,
  refund,
} from "./state";

const TARGET_MS = 25_000;

/** Verda model id from docs/VERDA_SWAP.md section 7. Sample values only: the mock runs no model. */
const MOCK_MODEL = "deepseek-4-1-flash-1017";
/** About 0.10 USD per million tokens, close to the section 7 example (6,632 tokens for 0.000664 USD). */
const USD_PER_TOKEN = 0.0000001;

/** Plausible, repeatable sample numbers for the nth LLM call of a run. */
function sampleLlm(n: number): LlmCall {
  const tokens = 2400 + ((n * 1543) % 4200);
  return {
    model: MOCK_MODEL,
    latency_ms: 900 + ((n * 677) % 1900),
    tokens,
    cost_usd: Math.round(tokens * USD_PER_TOKEN * 1_000_000) / 1_000_000,
  };
}

function freshCounters(): Counters {
  return { keenable_calls: 0, builtwith_lookups: 0, credits_spent: 0, credits_refunded: 0, llm_calls: 0, llm_cost_usd: 0 };
}

/** Count one step into the counters and return its LLM sample, if the step is an LLM call. */
function countLlm(counters: Counters, source: Source): LlmCall | undefined {
  if (source !== "llm") return undefined;
  const llm = sampleLlm(counters.llm_calls ?? 0);
  counters.llm_calls = (counters.llm_calls ?? 0) + 1;
  counters.llm_cost_usd = Math.round(((counters.llm_cost_usd ?? 0) + llm.cost_usd) * 1_000_000) / 1_000_000;
  return llm;
}
const REFUND_CREDITS = 5;

interface Step {
  stage: Stage;
  step: string;
  source: Source;
  message: string;
  action?: string; // price list action to debit
  weight: number;
  prospectId?: string;
  refundCredits?: number;
  apply?: (rec: CampaignRecord) => void;
}

const WEIGHT: Record<string, number> = {
  keenable_search: 1,
  timemachine_snapshot: 2.5,
  builtwith_lookup: 1.2,
  llm_step: 5,
  qualify_prospect: 2.5,
  draft_outreach: 3.5,
};

const SOURCE: Record<string, Source> = {
  keenable_search: "keenable",
  timemachine_snapshot: "keenable",
  builtwith_lookup: "builtwith",
  llm_step: "llm",
  qualify_prospect: "llm",
  draft_outreach: "llm",
};

export function buildPlan(rec: CampaignRecord): Step[] {
  const ds = rec.dataset;
  const id = (stage: Stage, step: string, message: string, action: string, extra: Partial<Step> = {}): Step => ({
    stage, step, message, action, source: SOURCE[action], weight: WEIGHT[action], ...extra,
  });
  const steps: Step[] = [];

  steps.push(id("competitors", "llm_step", `Reading ${ds.campaign.product_name} and its market`, "llm_step"));
  ds.competitors.forEach((c, ci) => {
    steps.push(id("competitors", "keenable_search", `Searching alternatives to ${ds.campaign.product_name}: ${c.name}`, "keenable_search"));
    steps.push(id("competitors", "keenable_search", `Reading pricing page of ${c.domain}`, "keenable_search", {
      apply: (r) => { r.reveal.competitors = ci + 1; },
    }));
  });

  ds.competitors.forEach((c) => {
    if (!c.history_available) {
      steps.push(id("triggers", "timemachine_snapshot", `No Time Machine history saved for ${c.domain}/pricing`, "timemachine_snapshot"));
      return;
    }
    c.triggers.forEach((t, ti) => {
      const big = c.name === ds.competitors[0].name && ti === 0;
      steps.push(id("triggers", "timemachine_snapshot", `Fetched ${c.domain} as of ${(t.before_acquired_at ?? "unknown").slice(0, 10)}`, "timemachine_snapshot"));
      steps.push(id("triggers", "timemachine_snapshot", `Fetched ${c.domain} as of ${(t.after_acquired_at ?? "unknown").slice(0, 10)}`, "timemachine_snapshot"));
      steps.push(id("triggers", "llm_step",
        big ? `PRICE INCREASE FOUND at ${c.name}: ${t.magnitude_text}` : `Trigger at ${c.name}: ${t.magnitude_text}`,
        "llm_step",
        { weight: big ? 8 : WEIGHT.llm_step, apply: (r) => { r.reveal.triggers.add(t.id); } }));
    });
  });

  ds.prospects.forEach((p) => {
    steps.push(id("prospects", "builtwith_lookup", `Tech history for ${p.domain}`, "builtwith_lookup", {
      prospectId: p.id,
      apply: (r) => { r.reveal.prospects.set(p.id, "found"); },
    }));
  });

  ds.prospects.forEach((p) => {
    steps.push(id("evidence", "keenable_search", `Searching evidence of switching intent: ${p.company}`, "keenable_search", { prospectId: p.id }));
    steps.push(id("evidence", "qualify_prospect",
      p.status === "unqualified" ? `${p.company} does not match the ICP` : `${p.company} scored ${p.intent_score}`,
      "qualify_prospect",
      { prospectId: p.id, apply: (r) => { r.reveal.prospects.set(p.id, "final"); } }));
    if (p.status === "unqualified") {
      steps.push({
        stage: "evidence", step: "refund_unqualified", source: "system", weight: 1.5, prospectId: p.id,
        message: `Refunded ${REFUND_CREDITS} credits, ${p.company} is unqualified`, refundCredits: REFUND_CREDITS,
      });
    }
  });

  ds.drafts.forEach((d, i) => {
    const company = ds.prospects.find((p) => p.id === d.prospect_id)?.company ?? "prospect";
    steps.push(id("outreach", "llm_step", `Planning message for ${company}`, "llm_step"));
    steps.push(id("outreach", "draft_outreach", `Drafted ${d.channel} message for ${company}`, "draft_outreach", {
      prospectId: d.prospect_id,
      apply: (r) => { r.reveal.drafts = i + 1; },
    }));
  });

  return steps;
}

export function planCost(rec: CampaignRecord): { gross: number; refunds: number } {
  const plan = buildPlan(rec);
  return {
    gross: plan.reduce((n, s) => n + (s.action ? priceOf(s.action) : 0), 0),
    refunds: plan.reduce((n, s) => n + (s.refundCredits ?? 0), 0),
  };
}

function emit(rec: CampaignRecord, e: Omit<RunEvent, "id" | "ts">): void {
  const event: RunEvent = { id: nextEventId(rec), ts: new Date().toISOString(), ...e };
  rec.run.events.push(event);
  rec.run.listeners.forEach((fn) => fn(event));
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function runLoop(rec: CampaignRecord): Promise<void> {
  const plan = buildPlan(rec);
  const totalWeight = plan.reduce((n, s) => n + s.weight, 0);
  const msPerWeight = (TARGET_MS * getTimeScale()) / totalWeight;
  const counters: Counters = freshCounters();
  const cid = rec.campaign.id;
  rec.campaign.status = "running";

  for (let i = 0; i < plan.length; i++) {
    const s = plan[i];
    await sleep(Math.round(s.weight * msPerWeight));
    if (rec.run.cancelled) return;

    const cost = s.action ? priceOf(s.action) : 0;
    while (cost > 0 && !canAfford(cost)) {
      const required = plan.slice(i).reduce((n, x) => n + (x.action ? priceOf(x.action) : 0), 0);
      rec.campaign.status = "paused_payment";
      emit(rec, {
        stage: s.stage, step: "payment_required", source: "creem", credits_delta: 0, counters: { ...counters },
        message: `Balance too low for the next step. Top up to continue.`,
        payment: paymentBody(required),
      });
      await new Promise<void>((resolve) => {
        const done = () => { off(); rec.run.wake = undefined; resolve(); };
        const off = onBalanceChange(() => { if (canAfford(required) || rec.run.cancelled) done(); });
        rec.run.wake = done;
      });
      if (rec.run.cancelled) return;
      rec.campaign.status = "running";
      if (canAfford(cost)) {
        emit(rec, {
          stage: s.stage, step: "resumed", source: "creem", credits_delta: 0, counters: { ...counters },
          message: "Top-up received, run continues",
        });
      }
    }

    let delta = 0;
    if (s.action) {
      delta = -debit(s.action, cid, s.prospectId ?? null);
      counters.credits_spent += -delta;
      if (s.action === "keenable_search" || s.action === "timemachine_snapshot") counters.keenable_calls += 1;
      if (s.action === "builtwith_lookup") counters.builtwith_lookups += 1;
    } else if (s.refundCredits) {
      refund("qualify_prospect", s.refundCredits, cid, s.prospectId ?? null);
      delta = s.refundCredits;
      counters.credits_refunded += delta;
    }
    s.apply?.(rec);
    const llm = countLlm(counters, s.source);
    emit(rec, {
      stage: s.stage, step: s.step, source: s.source, message: s.message, credits_delta: delta,
      counters: { ...counters }, ...(llm ? { llm } : {}),
    });
  }

  finish(rec, counters);
}

function computeRoi(rec: CampaignRecord, counters: Counters): Roi {
  const grossSpent = counters.credits_spent;
  const ds = rec.dataset;
  const qualified = ds.prospects.filter((p) => p.status !== "unqualified").length;
  const refunded = ds.prospects.reduce((n, p) => n + p.credits_refunded, 0);
  const net = grossSpent - refunded;
  return {
    credits_spent: net,
    qualified_leads: qualified,
    cost_per_qualified_lead: qualified ? Math.round((net / qualified) * 10) / 10 : null,
    offers_sent: 0,
    pipeline_value: null,
    pipeline_value_is_estimate: true,
    llm_calls: counters.llm_calls,
    llm_cost_usd: counters.llm_cost_usd,
  };
}

function finish(rec: CampaignRecord, counters: Counters): void {
  const roi = computeRoi(rec, counters);
  rec.campaign.roi = roi;
  rec.campaign.status = "done";
  rec.reveal.all = true;
  rec.run.finished = true;
  emit(rec, {
    stage: "done", step: "done", source: "system", credits_delta: 0, counters: { ...counters },
    message: `Run complete: ${roi.qualified_leads} qualified prospects`,
  });
}

// Stored history for replay campaigns: the same plan, no waiting and no wallet changes.
function synthesizeHistory(rec: CampaignRecord): void {
  const counters: Counters = freshCounters();
  for (const s of buildPlan(rec)) {
    let delta = 0;
    if (s.action) {
      delta = -priceOf(s.action);
      counters.credits_spent += -delta;
      if (s.action === "keenable_search" || s.action === "timemachine_snapshot") counters.keenable_calls += 1;
      if (s.action === "builtwith_lookup") counters.builtwith_lookups += 1;
    } else if (s.refundCredits) {
      delta = s.refundCredits;
      counters.credits_refunded += delta;
    }
    const llm = countLlm(counters, s.source);
    emit(rec, {
      stage: s.stage, step: s.step, source: s.source, message: s.message, credits_delta: delta,
      counters: { ...counters }, ...(llm ? { llm } : {}),
    });
  }
  finish(rec, counters);
}

export function estimateFor(rec: CampaignRecord): { min: number; max: number } {
  const { gross, refunds } = planCost(rec);
  return { min: Math.round((gross - refunds) * 0.7), max: gross };
}

export function startRun(rec: CampaignRecord): void {
  if (rec.run.started) return;
  rec.run.started = true;
  runLoop(rec).catch((err) => {
    rec.campaign.status = "failed";
    rec.run.errorListeners.forEach((fn) => fn(err));
  });
}

export function subscribe(campaignId: string, handlers: RunStreamHandlers, lastEventId?: string): Unsubscribe {
  const rec = getRecord(campaignId);
  let closed = false;
  let listener: ((e: RunEvent) => void) | undefined;
  let onErr: ((e: unknown) => void) | undefined;
  const safe = (fn: () => void) => {
    try { fn(); } catch (err) { handlers.onError?.(err); }
  };
  const timer = setTimeout(() => {
    if (closed) return;
    if (!rec) {
      handlers.onError?.(new ApiResponseError(404, "not_found", `Campaign ${campaignId} not found`));
      return;
    }
    if (rec.run.finished && rec.run.events.length === 0) synthesizeHistory(rec);
    safe(() => handlers.onOpen?.());
    const idx = lastEventId ? rec.run.events.findIndex((e) => e.id === lastEventId) : -1;
    for (const e of rec.run.events.slice(idx + 1)) {
      if (closed) return;
      safe(() => handlers.onEvent(e));
    }
    if (closed || rec.run.finished) return;
    listener = (e) => { if (!closed) safe(() => handlers.onEvent(e)); };
    onErr = (err) => { if (!closed) handlers.onError?.(err); };
    rec.run.listeners.add(listener);
    rec.run.errorListeners.add(onErr);
    startRun(rec);
  }, 0);
  return () => {
    closed = true;
    clearTimeout(timer);
    if (listener) rec?.run.listeners.delete(listener);
    if (onErr) rec?.run.errorListeners.delete(onErr);
  };
}
