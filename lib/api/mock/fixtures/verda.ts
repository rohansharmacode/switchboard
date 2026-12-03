// SAMPLE DATA. Competitor names are real companies, but every quote, price, date,
// and snapshot link below is invented for the mock demo. Prospect companies are fictional.
import { buildDataset, UNSUB } from "./dataset";

export const verdaDataset = buildDataset({
  preset: "verda",
  productName: "Verda",
  productUrl: "https://verda.com",
  extraTech: "PyTorch",
  competitors: [
    {
      name: "Lambda", domain: "lambda.ai", pricing: "H100 on demand from 2.99 USD per GPU hour", history: true,
      triggers: [
        ["price_increase", "H100 on demand up from 2.49 to 2.99 USD per GPU hour (+20%)", "2026-09-01",
          "H100 SXM: 2.49 USD per GPU hour", "H100 SXM: 2.99 USD per GPU hour", "2026-08-10", "2026-09-08", "pricing"],
        ["terms_change", "Minimum commitment raised to 3 months for clusters", "2026-10-10",
          "Cluster minimum: 1 month", "Cluster minimum: 3 months", "2026-09-22", "2026-10-14", "service/cluster"],
      ],
    },
    {
      name: "CoreWeave", domain: "coreweave.com", pricing: "Reserved capacity, quote based", history: true,
      triggers: [
        ["feature_removed", "On demand tier removed for small accounts", "2026-08-20",
          "On demand GPUs available to all accounts", "On demand GPUs for reserved contracts only", "2026-07-25", "2026-08-27", "pricing"],
      ],
    },
    {
      name: "RunPod", domain: "runpod.io", pricing: "Per second billing, H100 from 2.39 USD per hour", history: true,
      triggers: [
        ["price_increase", "Community cloud H100 up from 1.99 to 2.39 USD per hour (+20%)", "2026-10-01",
          "Community H100: 1.99 USD per hour", "Community H100: 2.39 USD per hour", "2026-09-12", "2026-10-06", "pricing"],
      ],
    },
    { name: "Vast.ai", domain: "vast.ai", pricing: "Marketplace pricing, varies by host", history: false, triggers: [] },
  ],
  evidencePool: [
    ["complaint", "GPU hour price jumped 20 percent, our training budget is gone"],
    ["alternatives_post", "European GPU cloud alternatives to Lambda?"],
    ["review", "On demand access disappeared for us, now we must sign a contract"],
    ["social", "Looking for H100 capacity in the EU with data residency"],
    ["job_ad", "Hiring: ML platform engineer, manage GPU clusters and cost"],
    ["complaint", "Three month minimum on clusters is a dealbreaker for a startup"],
    ["review", "Reliable, but the price changes keep coming"],
    ["alternatives_post", "Cheaper H100 hosting after the RunPod price change?"],
  ],
  prospects: [
    ["Nimbus Weights", "nimbusweights.example.com", 0, 0, 90, "qualified", "2024-01-15", "2026-11-21", 3],
    ["Alder Vision", "aldervision.example.com", 0, 0, 85, "qualified", "2024-05-06", "2026-11-17", 2],
    ["Cask Robotics", "caskrobotics.example.com", 0, 1, 80, "qualified", "2025-02-20", "2026-11-10", 3],
    ["Pinewood ML", "pinewoodml.example.com", 1, 0, 76, "qualified", "2024-08-09", "2026-11-04", 2],
    ["Strata Speech", "strataspeech.example.com", 2, 0, 83, "qualified", "2025-01-27", "2026-11-23", 4],
    ["Ember Genomics", "embergenomics.example.com", 2, 0, 70, "qualified", "2024-10-10", "2026-10-28", 2],
    ["Ridgeback AI", "ridgeback.example.com", 1, 0, 63, "qualified", "2025-04-03", "2026-10-16", 2],
    ["Lantern Audio", "lanternaudio.example.com", 3, -1, 57, "qualified", "2024-06-18", "2026-11-07", 2],
    ["Okra Models", "okramodels.example.com", 0, 0, 53, "new", "2025-07-22", "2026-11-12", 2],
    ["Thistle Compute", "thistle.example.com", 2, 0, 42, "new", "2025-09-09", "2026-10-25", 2],
    ["Garnet Sim", "garnetsim.example.com", 0, 1, 24, "unqualified", "2023-11-01", "2026-09-15", 2],
    ["Foxglove Data", "foxglove.example.com", 1, 0, 15, "unqualified", "2025-03-30", "2026-09-01", 2],
  ],
  drafts: [
    [0, "email", "Lambda H100 up 20%? EU capacity at a steady rate", `Hi Nimbus team,\n\nLambda moved H100 to 2.99 USD per GPU hour. Verda offers EU capacity without a long commitment. Evidence: https://forum.example.com/verda/0-0\n\n${UNSUB}`],
    [1, "email", "No three month minimum", `Hi Alder Vision,\n\nYou mentioned the cluster minimum. Verda starts monthly. Source: https://forum.example.com/verda/1-0\n\n${UNSUB}`],
    [4, "linkedin", "RunPod community price change", "Hi Strata Speech, saw the thread on community H100 prices. Happy to compare. https://forum.example.com/verda/4-0 Reply STOP to opt out."],
    [3, "email", "On demand access, back", `Hi Pinewood,\n\nCoreWeave moved on demand to contract only. Quick note on Verda.\n\n${UNSUB}`, "evidence_linked"],
    [2, "email", "Cluster commitments", "Hi Cask team,\n\nLambda clusters now need three months. Verda does not. Evidence: https://forum.example.com/verda/2-0", "opt_out_link"],
  ],
});
