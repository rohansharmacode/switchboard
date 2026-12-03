// Simulated campaign run: about 25 s, debits from the price list, one 402 pause, resume after top-up.
import type { RunStreamHandlers, Unsubscribe } from "../api";
import type { Counters, Roi, RunEvent, Source, Stage } from "../types";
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
      steps.push(id("triggers", "timemachine_snapshot", `Fetched ${c.domain} as of ${t.before_acquired_at.slice(0, 10)}`, "timemachine_snapshot"));
      steps.push(id("triggers", "timemachine_snapshot", `Fetched ${c.domain} as of ${t.after_acquired_at.slice(0, 10)}`, "timemachine_snapshot"));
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
  const counters: Counters = { keenable_calls: 0, builtwith_lookups: 0, credits_spent: 0 };
  const cid = rec.campaign.id;
  rec.campaign.status = "running";

  for (let i = 0; i < plan.length; i++) {
    const s = plan[i];
    await sleep(Math.round(s.weight * msPerWeight));
    if (rec.run.cancelled) return;

    const cost = s.action ? priceOf(s.action) : 0;
    if (cost > 0 && !canAfford(cost)) {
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
      emit(rec, {
        stage: s.stage, step: "resumed", source: "creem", credits_delta: 0, counters: { ...counters },
        message: "Top-up received, run continues",
      });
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
    }
    s.apply?.(rec);
    emit(rec, {
      stage: s.stage, step: s.step, source: s.source, message: s.message, credits_delta: delta,
      counters: { ...counters },
    });
  }

  const ds = rec.dataset;
  const qualified = ds.prospects.filter((p) => p.status !== "unqualified").length;
  const refunded = ds.prospects.reduce((n, p) => n + p.credits_refunded, 0);
  const net = counters.credits_spent - refunded;
  const roi: Roi = {
    credits_spent: net,
    qualified_leads: qualified,
    cost_per_qualified_lead: qualified ? Math.round((net / qualified) * 10) / 10 : null,
    offers_sent: 0,
    pipeline_value: null,
    pipeline_value_is_estimate: true,
  };
  rec.campaign.roi = roi;
  rec.campaign.status = "done";
  rec.reveal.all = true;
  rec.run.finished = true;
  emit(rec, {
    stage: "done", step: "done", source: "system", credits_delta: 0, counters: { ...counters },
    message: `Run complete: ${qualified} qualified prospects`,
  });
}

export function startRun(rec: CampaignRecord): void {
  if (rec.run.started) return;
  rec.run.started = true;
  void runLoop(rec);
}

export function subscribe(campaignId: string, handlers: RunStreamHandlers, lastEventId?: string): Unsubscribe {
  const rec = getRecord(campaignId);
  let closed = false;
  let listener: ((e: RunEvent) => void) | undefined;
  if (!rec) {
    setTimeout(() => handlers.onError?.(new Error(`Campaign ${campaignId} not found`)), 0);
    return () => {};
  }
  const timer = setTimeout(() => {
    if (closed) return;
    handlers.onOpen?.();
    const idx = lastEventId ? rec.run.events.findIndex((e) => e.id === lastEventId) : -1;
    rec.run.events.slice(idx + 1).forEach((e) => handlers.onEvent(e));
    if (rec.run.finished) return;
    listener = (e) => { if (!closed) handlers.onEvent(e); };
    rec.run.listeners.add(listener);
    startRun(rec);
  }, 0);
  return () => {
    closed = true;
    clearTimeout(timer);
    if (listener) rec.run.listeners.delete(listener);
  };
}
