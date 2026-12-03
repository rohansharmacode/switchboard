# Switchboard API

Run from the repository root:

```sh
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/uvicorn backend.main:app --reload --port 8000
```

Set the variables in `backend/.env.example` in the process environment. The database is a local SQLite file; keep it on persistent storage. The API uses a single demo account with no authentication, so do not expose it publicly beyond the controlled demo. Set `NEXT_PUBLIC_API_MODE=live` and `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000` in the frontend.

Create a Creem product for credit top-ups and another for offers. Register `POST /api/webhooks/creem` as the test-mode webhook. The webhook secret must match that environment. Start with zero credits, create a top-up checkout, and pay it to fund a campaign. `CREEM_TEST_MODE=true` enables `/api/dev/simulate-paid` for offer checkouts.

Keenable and BuiltWith keys are required for a live run. The runner records only price changes supported by a historical result with a capture timestamp; if no timestamp is supplied, history is unavailable. `KEENABLE_QUERY_TIME` selects the point-in-time search date. BuiltWith Lists API detection dates are used for lead recency. Contacts are outside the current frontend contract and are not fetched. A failed provider call sets the campaign to `failed` and emits an error event. A lead costs 40 credits; unqualified leads are charged and refunded atomically. Integration calls are counted but do not spend Switchboard credits. Offers are not billed.

This process runs work in its FastAPI worker and stores stream events in SQLite. Use a single Uvicorn worker for the demo. Production deployment needs an external job runner and event bus before horizontal scaling.
