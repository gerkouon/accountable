from __future__ import annotations

from datetime import date
from typing import Any

from pydantic import BaseModel, field_validator

from app.auth.names import AddedBy
from app.timestamps import UtcTimestamp
from app.validation import WEB_ADDRESS, optional_text, required_text, trimmed


class _OrganizationFields(BaseModel):
    @field_validator("name", check_fields=False)
    @classmethod
    def _name(cls, value: Any) -> str:
        return required_text(value, missing="Enter a name.", label="Name", max_length=120)

    @field_validator("website", check_fields=False)
    @classmethod
    def _website(cls, value: Any) -> str | None:
        value = trimmed(value)
        if not value:
            return None
        if not WEB_ADDRESS.match(value):
            raise ValueError("Enter a valid web address.")
        return value

    @field_validator("industry", check_fields=False)
    @classmethod
    def _industry(cls, value: Any) -> str | None:
        return optional_text(value, label="Industry", max_length=60)

    @field_validator("notes", check_fields=False)
    @classmethod
    def _notes(cls, value: Any) -> str | None:
        return optional_text(value, label="Notes", max_length=5000)


class OrganizationCreate(_OrganizationFields):
    name: str
    website: str | None = None
    industry: str | None = None
    notes: str | None = None


class OrganizationUpdate(_OrganizationFields):
    """PATCH: a field that is sent is saved as sent, and one that is left out is not touched (call 7)."""

    name: str | None = None
    website: str | None = None
    industry: str | None = None
    notes: str | None = None


class OrganizationOut(BaseModel):
    id: int
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    created_at: UtcTimestamp
    updated_at: UtcTimestamp
    added_by: AddedBy
    contact_count: int
    open_deal_count: int


class ContactBrief(BaseModel):
    id: int
    name: str
    job_title: str | None
    email: str | None
    phone: str | None
    status: str


class DealBrief(BaseModel):
    id: int
    name: str
    stage: str
    value: int
    probability: int
    close_date: date | None
    contact_id: int
    contact_name: str


class OrganizationDetail(OrganizationOut):
    contacts: list[ContactBrief]
    deals: list[DealBrief]


class DeleteImpact(BaseModel):
    contacts: int
    deals: int
    activities: int
