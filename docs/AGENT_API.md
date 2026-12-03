# Agent API (v1)

Outside AI agents use Switchboard with their own API key. Each key has its own prepaid credit wallet. The runner charges that wallet per step through the same ledger and prices as the web app (`GET /api/pricing`). CREEM test mode only: with `CREEM_TEST_MODE` not `true`, top-up and campaign start return 503.

Auth: `Authorization: Bearer sb_agent_...`. Only a SHA-256 hash of the key is stored. A new wallet starts at 0 credits.

| Method | Path | Result |
| --- | --- | --- |
| POST | `/api/agent/v1/keys` | `{agent_id, api_key, balance: 0}`. The key is shown once. |
| GET | `/api/agent/v1/wallet` | Balance, ledger, pricing, packs for this key. |
| GET | `/api/agent/v1/pricing` | Credits per step and packs. |
| POST | `/api/agent/v1/topup` `{pack_id}` | CREEM test checkout URL. Paid credits go to this key only. |
| POST | `/api/agent/v1/campaigns` `{product_url}` | 201 campaign, or 402 `{balance, required, checkout_url, packs}`. |
| POST | `/api/agent/v1/campaigns/{id}/rerun` | 201 new campaign with the same inputs, billed to this key; 402, 404 or 409 like start. |
| GET | `/api/agent/v1/campaigns/{id}` | Status, competitors with switch triggers, prospects, ROI, balance. 402 with `payment_required.checkout_url` when the run paused for credits. Another key gets 404. |

Flow: create key, start campaign, get 402, open `checkout_url` (CREEM test card), poll the campaign. The CREEM webhook or the test checkout poll credits the wallet and the paused run resumes.
