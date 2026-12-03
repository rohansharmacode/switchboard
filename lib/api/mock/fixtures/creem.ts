// SAMPLE DATA. Competitor names are real companies, but every quote, price, date,
// and snapshot link below is invented for the mock demo. Prospect companies are fictional.
import { buildDataset, UNSUB } from "./dataset";

export const creemDataset = buildDataset({
  preset: "creem",
  productName: "CREEM",
  productUrl: "https://creem.io",
  extraTech: "Next.js",
  competitors: [
    {
      name: "Paddle", domain: "paddle.com", pricing: "5% + 50c per checkout, payout hold 14 days", history: true,
      triggers: [
        ["price_increase", "Checkout fee up from 5% to 6% + 50c (+20%)", "2026-09-01",
          "Pricing: 5% + 50c per transaction", "Pricing: 6% + 50c per transaction", "2026-08-12", "2026-09-09", "pricing"],
        ["terms_change", "Payout hold extended from 14 to 30 days", "2026-10-15",
          "Payouts are released 14 days after the sale", "Payouts are released 30 days after the sale", "2026-09-30", "2026-10-20", "legal/terms"],
      ],
    },
    {
      name: "Lemon Squeezy", domain: "lemonsqueezy.com", pricing: "5% + 50c, payouts monthly", history: true,
      triggers: [
        ["limit_cut", "Free plan product cap cut from 10 to 3", "2026-07-01",
          "Free: up to 10 products", "Free: up to 3 products", "2026-06-10", "2026-07-08", "pricing"],
      ],
    },
    {
      name: "Stripe", domain: "stripe.com", pricing: "2.9% + 30c, tax and Billing extra", history: true,
      triggers: [
        ["price_increase", "Billing fee up from 0.5% to 0.7% (+40%)", "2026-09-01",
          "Billing: 0.5% of recurring volume", "Billing: 0.7% of recurring volume", "2026-08-15", "2026-09-10", "billing/pricing"],
      ],
    },
    { name: "Gumroad", domain: "gumroad.com", pricing: "10% flat fee", history: false, triggers: [] },
  ],
  evidencePool: [
    ["complaint", "Paddle just raised its fee again, we are looking at other merchants of record"],
    ["alternatives_post", "Best Paddle alternatives for a small SaaS in 2026?"],
    ["review", "Payout hold of 30 days hurts our cash flow, support gave no exceptions"],
    ["social", "Anyone moved from Stripe Billing to something cheaper after the fee change?"],
    ["job_ad", "Hiring: finance ops, must reconcile Paddle and Stripe payouts monthly"],
    ["complaint", "Free tier cap is now 3 products, time to migrate"],
    ["review", "Great product, but fees keep creeping up every year"],
    ["alternatives_post", "Switching our checkout away from Lemon Squeezy, what are the options?"],
  ],
  prospects: [
    ["Northwind Apps", "northwind-apps.example.com", 0, 0, 91, "qualified", "2023-02-01", "2026-11-20", 3],
    ["Brightloop Labs", "brightloop.example.com", 0, 0, 86, "qualified", "2022-08-14", "2026-11-18", 2],
    ["Quillbase", "quillbase.example.com", 0, 1, 79, "qualified", "2024-01-09", "2026-11-12", 3],
    ["Tallow Studio", "tallow.example.com", 1, 0, 74, "qualified", "2023-05-20", "2026-11-02", 2],
    ["Fernwood Tools", "fernwood.example.com", 2, 0, 88, "qualified", "2021-11-03", "2026-11-25", 4],
    ["Orbit Pantry", "orbitpantry.example.com", 2, 0, 71, "qualified", "2024-06-30", "2026-10-29", 2],
    ["Lumen Kiln", "lumenkiln.example.com", 1, 0, 66, "qualified", "2025-02-11", "2026-10-21", 2],
    ["Cobalt Harbor", "cobaltharbor.example.com", 3, -1, 58, "qualified", "2023-09-04", "2026-11-08", 2],
    ["Marlow Notes", "marlownotes.example.com", 0, 0, 52, "new", "2025-04-15", "2026-11-14", 2],
    ["Pebble Forge", "pebbleforge.example.com", 2, 0, 47, "new", "2024-10-01", "2026-11-01", 2],
    ["Gridwell", "gridwell.example.com", 1, 0, 28, "unqualified", "2022-03-22", "2026-09-12", 2],
    ["Ashgrove Media", "ashgrove.example.com", 0, 1, 19, "unqualified", "2021-07-19", "2026-08-30", 2],
  ],
  drafts: [
    [0, "email", "Paddle moved to 6% + 50c. Here is a cheaper checkout", `Hi Northwind team,\n\nPaddle raised its checkout fee to 6% + 50c on 1 September. CREEM keeps the merchant of record role at a lower rate. Evidence: https://forum.example.com/creem/0-0\n\n${UNSUB}`],
    [1, "email", "A 14 day payout window, kept", `Hi Brightloop,\n\nYou posted about the longer payout hold. We can keep payouts short. Source: https://forum.example.com/creem/1-0\n\n${UNSUB}`],
    [4, "linkedin", "Stripe Billing fee change", "Hi Fernwood, saw the thread on Billing fees moving to 0.7%. Happy to share a side by side comparison. https://forum.example.com/creem/4-0 Reply STOP to opt out."],
    [2, "email", "Payout hold change at Paddle", `Hi Quillbase,\n\nThe hold moved to 30 days. Quick note on how we handle payouts.\n\n${UNSUB}`, "evidence_linked"],
    [3, "email", "Lemon Squeezy free plan cap", "Hi Tallow Studio,\n\nThe free cap dropped to 3 products. CREEM has no product cap. Evidence: https://forum.example.com/creem/3-0", "opt_out_link"],
  ],
});
