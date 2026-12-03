// SAMPLE DATA. Competitor names are real companies, but every quote, price, date,
// and snapshot link below is invented for the mock demo. Prospect companies are fictional.
import { buildDataset, UNSUB } from "./dataset";

export const keenableDataset = buildDataset({
  preset: "keenable",
  productName: "Keenable",
  productUrl: "https://keenable.ai",
  extraTech: "LangChain",
  competitors: [
    {
      name: "Brave Search API", domain: "brave.com", pricing: "From 3 USD per 1,000 queries", history: true,
      triggers: [
        ["price_increase", "Query price up from 3 to 5 USD per 1,000 (+67%)", "2026-08-01",
          "Search API: 3 USD per 1,000 queries", "Search API: 5 USD per 1,000 queries", "2026-07-10", "2026-08-06", "search/api"],
        ["limit_cut", "Free plan cut from 2,000 to 1,000 queries a month", "2026-10-01",
          "Free: 2,000 queries per month", "Free: 1,000 queries per month", "2026-09-14", "2026-10-05", "search/api"],
      ],
    },
    {
      name: "Tavily", domain: "tavily.com", pricing: "1 credit per basic search, plans from 30 USD", history: true,
      triggers: [
        ["limit_cut", "Free tier credits cut from 1,000 to 500", "2026-09-01",
          "Researcher plan: 1,000 free API credits per month", "Researcher plan: 500 free API credits per month", "2026-08-05", "2026-09-04", "pricing"],
      ],
    },
    {
      name: "Exa", domain: "exa.ai", pricing: "Per 1,000 searches, contents billed separately", history: true,
      triggers: [
        ["terms_change", "Caching of results no longer allowed", "2026-10-20",
          "You may cache results for up to 30 days", "You may not store or cache results", "2026-09-25", "2026-10-24", "terms"],
      ],
    },
    { name: "SerpApi", domain: "serpapi.com", pricing: "Monthly plans from 75 USD", history: false, triggers: [] },
  ],
  evidencePool: [
    ["complaint", "Search API bill doubled this quarter, agents make a lot of calls"],
    ["alternatives_post", "Alternatives to Brave Search API for LLM agents?"],
    ["review", "The new free tier is too small to test an agent loop"],
    ["social", "Anyone else hit by the caching rule change on search results?"],
    ["job_ad", "Hiring: agent engineer, experience with web search APIs and retrieval"],
    ["complaint", "Search cost per task is now our biggest line item"],
    ["review", "Good quality, but pricing keeps going up with no notice"],
    ["alternatives_post", "Looking for a search API that allows result caching"],
  ],
  prospects: [
    ["Plumeria Agents", "plumeria.example.com", 0, 0, 92, "qualified", "2024-02-01", "2026-11-22", 3],
    ["Kestrel Research", "kestrel.example.com", 0, 0, 87, "qualified", "2024-04-12", "2026-11-19", 2],
    ["Sable Copilot", "sablecopilot.example.com", 0, 1, 81, "qualified", "2025-01-08", "2026-11-11", 3],
    ["Hollow Oak AI", "hollowoak.example.com", 1, 0, 77, "qualified", "2024-09-02", "2026-11-05", 2],
    ["Delta Fennel", "deltafennel.example.com", 2, 0, 84, "qualified", "2025-03-17", "2026-11-24", 4],
    ["Wren Analytics", "wren.example.com", 1, 0, 69, "qualified", "2024-11-21", "2026-10-30", 2],
    ["Ironleaf", "ironleaf.example.com", 2, 0, 64, "qualified", "2025-05-05", "2026-10-18", 2],
    ["Mosaic Pilot", "mosaicpilot.example.com", 3, -1, 59, "qualified", "2024-07-30", "2026-11-09", 2],
    ["Tern Desk", "terndesk.example.com", 0, 0, 55, "new", "2025-06-14", "2026-11-13", 2],
    ["Birchlight", "birchlight.example.com", 1, 0, 44, "new", "2025-08-01", "2026-10-27", 2],
    ["Quarry Labs", "quarry.example.com", 0, 1, 26, "unqualified", "2023-12-12", "2026-09-20", 2],
    ["Vesper Bots", "vesperbots.example.com", 2, 0, 17, "unqualified", "2025-02-02", "2026-09-03", 2],
  ],
  drafts: [
    [0, "email", "Search costs up 67%? A cheaper loop for agents", `Hi Plumeria team,\n\nBrave's query price rose to 5 USD per 1,000. Keenable returns fresh pages with Time Machine history. Evidence: https://forum.example.com/keenable/0-0\n\n${UNSUB}`],
    [1, "email", "Keep your agent loop, cut the bill", `Hi Kestrel,\n\nYou mentioned the cost per task. Here is how teams cut it. Source: https://forum.example.com/keenable/1-0\n\n${UNSUB}`],
    [4, "linkedin", "Caching results with Keenable", "Hi Delta Fennel, saw the thread on the caching rule change. Keenable allows caching. https://forum.example.com/keenable/4-0 Reply STOP to opt out."],
    [3, "email", "Tavily free credits halved", `Hi Hollow Oak,\n\nThe free tier is now 500 credits. A quick comparison for you.\n\n${UNSUB}`, "evidence_linked"],
    [2, "email", "Brave free tier cut", "Hi Sable team,\n\nThe free plan is now 1,000 queries. See Keenable limits. Evidence: https://forum.example.com/keenable/2-0", "opt_out_link"],
  ],
});
