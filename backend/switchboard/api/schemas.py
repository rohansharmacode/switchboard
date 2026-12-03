"""Request bodies. Responses follow docs/API_CONTRACT.md."""
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl


class CampaignInput(BaseModel):
    product_url: HttpUrl
    # Both are sent to the LLM prompts, so they are bounded.
    region: str | None = Field(None, max_length=120)
    icp: str | None = Field(None, max_length=1000)
    preset: Literal['creem', 'keenable', 'verda'] | None = None


class TopupInput(BaseModel):
    pack_id: str
