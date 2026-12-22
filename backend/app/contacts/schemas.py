from __future__ import annotations

from datetime import date
from typing import Any

from pydantic import BaseModel, Field, field_validator

from app.auth.names import AddedBy
from app.tables import CONTACT_STATUSES
from app.timestamps import UtcTimestamp
from app.validation import EMAIL_ADDRESS, optional_text, required_text, trimmed


class _ContactFields(BaseModel):
    @field_validator("name", check_fields=False)
    @classmethod
    def _name(cls, value: Any) -> str:
        return required_text(value, missing="Enter a name.", label="Name", max_length=120)

    @field_validator("organization_id", check_fields=False)
    @classmethod
    def _organization(cls, value: Any) -> int:
        if value is None:
            raise ValueError("Choose an organization.")
        return value

    @field_validator("job_title", check_fields=False)
    @classmethod
    def _job_title(cls, value: Any) -> str | None:
        return optional_text(value, label="Job title", max_length=80)

    @field_validator("email", check_fields=False)
    @classmethod
    def _email(cls, value: Any) -> str | None:
        value = trimmed(value)
        if not value:
            return None
        if not EMAIL_ADDRESS.match(value):
            raise ValueError("Enter a valid email address.")
        return value

    @field_validator("phone", check_fields=False)
    @classmethod
    def _phone(cls, value: Any) -> str | None:
        return optional_text(value, label="Phone", max_length=40)

    @field_validator("status", check_fields=False)
    @classmethod
    def _status(cls, value: Any) -> str:
        if value not in CONTACT_STATUSES:
            raise ValueError("Choose a status.")
        return value


class ContactCreate(_ContactFields):
    name: str
    # Validated even when left out, so a missing organization gets the plain message.
    organization_id: int | None = Field(default=None, validate_default=True)
    job_title: str | None = None
    email: str | None = None
    phone: str | None = None
    status: str = "lead"


class ContactUpdate(_ContactFields):
    """PATCH: a field that is sent is saved as sent, and one that is left out is not touched (call 7)."""

    name: str | None = None
    organization_id: int | None = None
    job_title: str | None = None
    email: str | None = None
    phone: str | None = None
    status: str | None = None


class ContactOut(BaseModel):
    id: int
    organization_id: int
    organization_name: str
    name: str
    job_title: str | None
    email: str | None
    phone: str | None
    status: str
    created_at: UtcTimestamp
    updated_at: UtcTimestamp
    added_by: AddedBy


class ContactDeal(BaseModel):
    id: int
    name: str
    stage: str
    value: int
    probability: int
    close_date: date | None


class ContactDetail(ContactOut):
    deals: list[ContactDeal]


class DealRef(BaseModel):
    id: int
    name: str


class ContactDeleteImpact(BaseModel):
    activities: int
    blocking_deals: list[DealRef]
