"""Request and response models for the API. Source of truth: docs/API_CONTRACT.md.

Routes serialise with `exclude_unset`, so optional contract fields that a record
does not have are omitted rather than sent as null (the frontend's zod schemas
treat "optional" and "nullable" differently).
"""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl

CampaignStatus = Literal['queued', 'running', 'done', 'failed', 'paused_payment']


class CampaignInput(BaseModel):
    product_url: HttpUrl
    # Both are sent to the LLM prompts, so they are bounded.
    region: str | None = Field(None, max_length=120)
    icp: str | None = Field(None, max_length=1000)
    preset: Literal['creem', 'keenable', 'verda'] | None = None


class TopupInput(BaseModel):
    pack_id: str


class AgentInput(BaseModel):
    name: str = Field('agent', min_length=1, max_length=64)


class Record(BaseModel):
    """A stored JSON record: extra fields written by the runner are passed through."""
    model_config = ConfigDict(extra='allow')


class ErrorBody(BaseModel):
    error: str
    message: str | None = None


class Money(BaseModel):
    amount: int
    currency: str


class Pack(BaseModel):
    id: str
    credits: int
    price: Money


class PaymentRequiredBody(ErrorBody):
    balance: int
    required: int
    checkout_url: str
    packs: list[Pack]


class Roi(BaseModel):
    credits_spent: int
    qualified_leads: int
    cost_per_qualified_lead: float | None
    offers_sent: int
    pipeline_value: Money | None
    pipeline_value_is_estimate: bool
    llm_calls: int | None = None
    llm_cost_usd: float | None = None


class Campaign(BaseModel):
    id: str
    product_name: str
    product_url: str
    status: CampaignStatus
    created_at: str
    roi: Roi | None = None


class Estimate(BaseModel):
    credits_min: int
    credits_max: int
    basis: str


class Trigger(Record):
    id: str
    type: str
    magnitude_text: str
    effective_date: str | None = None
    before_quote: str | None
    after_quote: str | None
    before_acquired_at: str | None
    after_acquired_at: str | None
    source_url: str
    before_snapshot_url: str | None = None
    after_snapshot_url: str | None = None


class Competitor(Record):
    name: str
    domain: str
    pricing_summary: str
    triggers: list[Trigger]
    history_available: bool = True


class Evidence(Record):
    id: str | None = None
    kind: str
    quote: str | None
    source: Literal['keenable', 'builtwith'] | None = None
    url: str
    acquired_at: str


class Tech(BaseModel):
    name: str
    first_seen: str
    last_seen: str


class Prospect(Record):
    id: str
    company: str
    domain: str
    competitor_used: str
    trigger_id: str | None = None
    tech: list[Tech]
    intent_score: int = Field(ge=0, le=100)
    evidence: list[Evidence]
    status: Literal['new', 'qualified', 'unqualified', 'offered', 'won']
    credits_refunded: int = 0
    qualification_reason: str | None = None
    disqualify_reason: str | None = None


class LedgerEntry(BaseModel):
    id: str
    ts: str
    action: str
    credits: int
    kind: Literal['debit', 'refund', 'topup']
    campaign_id: str | None
    prospect_id: str | None


class Wallet(BaseModel):
    balance: int
    packs: list[Pack]
    ledger: list[LedgerEntry]


class TopupResponse(BaseModel):
    checkout_url: str


class PriceItem(BaseModel):
    action: str
    label: str
    credits: int


class Health(BaseModel):
    status: Literal['ok', 'degraded']
    database: Literal['ok', 'unavailable']


class Ok(BaseModel):
    ok: bool


def errors(*codes):
    """OpenAPI documentation for the error responses a route can return."""
    return {code: {'model': PaymentRequiredBody if code == 402 else ErrorBody} for code in codes}
