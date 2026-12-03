export const copy = {
  shell: {
    productName: "Switchboard",
    pitch:
      "Your competitor just raised prices. Their unhappy customers are your best leads. Switchboard finds them, proves why, and sends each one an offer. Every step runs on CREEM credits.",
    poweredBy: "Powered by Keenable and CREEM",
    replayBadge: "REPLAY",
    replayTooltip: "You are watching saved data. Nothing here is live.",
    testModeBadge: "TEST MODE",
    testModeTooltip: "CREEM test mode. No real money moves.",
  },
  start: {
    headline: "Find the customers a price hike just pushed out the door",
    urlLabel: "Competitor website",
    urlPlaceholder: "https://competitor.com",
    presetsLabel: "Or try a preset",
    presets: { creem: "CREEM", keenable: "Keenable", verda: "Verda" },
    advancedLabel: "More options",
    regionLabel: "Region",
    regionPlaceholder: "For example: Nordics",
    idealCustomerLabel: "Ideal customer",
    idealCustomerPlaceholder: "For example: SaaS team of 10 to 50 people",
    startButton: "Start run",
    estimate: (min: number, max: number): string =>
      `Estimate: ${min} to ${max} credits`,
  },
  run: {
    stages: {
      competitors: "Competitors",
      triggers: "Triggers",
      prospects: "Prospects",
      evidence: "Evidence",
      outreach: "Outreach",
      done: "Done",
    },
    counters: {
      keenableCalls: "Keenable calls",
      builtwithLookups: "BuiltWith lookups",
      creditsSpent: "Credits spent",
    },
    reconnecting: "Connection lost. Reconnecting and picking up where we left off.",
  },
  competitors: {
    triggerTypes: {
      price_increase: "Price increase",
      limit_cut: "Limit cut",
      feature_removed: "Feature removed",
      terms_change: "Terms change",
    },
    before: "Before",
    after: "After",
    noHistory: "No history saved for this page",
  },
  prospects: {
    columns: {
      company: "Company",
      trigger: "Trigger",
      fit: "Fit",
      evidence: "Evidence",
      status: "Status",
    },
    filters: {
      label: "Filter",
      all: "All",
      byTrigger: "By trigger",
      qualified: "Qualified only",
    },
    drawer: {
      evidence: "Evidence",
      techHistory: "Tech history",
    },
  },
  outreach: {
    approve: "Approve",
    reject: "Reject",
    edit: "Edit",
    checks: {
      title: "Compliance checks",
      consent: "Business contact, not a private person",
      unsubscribe: "Includes a way to opt out",
      claims: "Every claim links to evidence",
    },
    queued: "Queued. No real send in the demo.",
  },
  wallet: {
    balance: "Balance",
    credits: "credits",
    ledgerTitle: "Ledger",
    ledgerKinds: { debit: "Debit", refund: "Refund", topup: "Top up" },
    priceListTitle: "Price list",
    topUpButton: "Top up",
    refundExplainer:
      "If a step fails, CREEM credits come back to your balance automatically.",
  },
  payment: {
    title: "Not enough credits",
    body: (balance: number, required: number): string =>
      `You have ${balance} credits. This step needs ${required}. Top up to continue.`,
    waiting: "Waiting for payment",
    paid: "Payment received. Resuming your run.",
  },
  roi: {
    title: "Return on credits",
    creditsSpent: "Credits spent",
    costPerQualifiedLead: "Cost per qualified lead",
    offers: "Offers",
    pipelineValue: "Pipeline value",
    estimate: "estimate",
  },
  campaign: {
    tabs: { run: "Run", competitors: "Competitors", prospects: "Prospects", outreach: "Outreach" },
    status: {
      queued: "Queued",
      running: "Running",
      done: "Done",
      failed: "Failed",
      paused_payment: "Paused for payment",
    },
    stream: {
      connecting: "Connecting to the run",
      open: "Run in progress",
      done: "Run complete",
      error: "The run stream could not open",
    },
    savedRunTitle: "This is a saved run",
    savedRunBody: "The step log was not kept. The results are ready to read.",
    paused: "Run paused. Waiting for a credit top up.",
    seeTriggers: "See switch triggers",
    roiNotReady: "Not reported yet",
    roiFallbackNote: "Live total from the run. Final figures arrive when the run ends.",
  },
  states: {
    empty: {
      title: "Nothing here yet",
      body: "Start a run to fill this screen.",
      action: "Start a run",
    },
    error: {
      title: "Something went wrong",
      body: "The request failed. Try again.",
      retry: "Retry",
    },
    schemaMismatch: {
      title: "The server sent data we did not expect",
      body: "Reload the page. If it keeps happening, tell the team.",
    },
  },
} as const;
