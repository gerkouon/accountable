from __future__ import annotations

from datetime import date
from typing import Any

from pydantic import BaseModel, Field, field_validator

from app.auth.names import AddedBy
from app.deals.stages import STAGE_KEYS
from app.timestamps import UtcTimestamp
from app.validation import required_text

MAX_VALUE = 1_000_000_000


def _whole(value: Any) -> int | None:
    """A whole number, or None when it isn't one. `12.0` counts, `12.5` and `"12"` don't."""
    if isinstance(value, bool):
        return None
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return value if isinstance(value, int) else None


class _DealFields(BaseModel):
    @field_validator("name", check_fields=False)
    @classmethod
    def _name(cls, value: Any) -> str:
        return required_text(value, missing="Enter a name.", label="Name", max_length=140)

    @field_validator("organization_id", check_fields=False)
    @classmethod
    def _organization(cls, value: Any) -> int:
        if value is None:
            raise ValueError("Choose an organization.")
        return value

    @field_validator("contact_id", check_fields=False)
    @classmethod
    def _contact(cls, value: Any) -> int:
        if value is None:
            raise ValueError("Choose a main contact.")
        return value

    @field_validator("stage", check_fields=False)
    @classmethod
    def _stage(cls, value: Any) -> str:
        if value not in STAGE_KEYS:
            raise ValueError("Choose a stage.")
        return value

    @field_validator("value", mode="before", check_fields=False)
    @classmethod
    def _value(cls, value: Any) -> int:
        number = _whole(value)
        if number is None:
            raise ValueError(
                "Enter a value of 0 or more."
                if value is None
                else "Enter a whole number of dollars."
            )
        if number < 0:
            raise ValueError("Enter a value of 0 or more.")
        if number > MAX_VALUE:
            raise ValueError(f"Value can be up to USD {MAX_VALUE:,}.")
        return number

    @field_validator("probability", mode="before", check_fields=False)
    @classmethod
    def _probability(cls, value: Any) -> int | None:
        if value is None:
            return None
        number = _whole(value)
        if number is None or not 0 <= number <= 100:
            raise ValueError("Enter a probability from 0 to 100.")
        return number

    @field_validator("close_date", mode="before", check_fields=False)
    @classmethod
    def _close_date(cls, value: Any) -> Any:
        return None if isinstance(value, str) and not value.strip() else value


class DealCreate(_DealFields):
    name: str
    organization_id: int | None = Field(default=None, validate_default=True)
    contact_id: int | None = Field(default=None, validate_default=True)
    stage: str = "new"
    value: int | None = Field(default=None, validate_default=True)
    # Left out, it starts at the stage's usual one (RUL-6).
    probability: int | None = None
    close_date: date | None = None


class DealUpdate(_DealFields):
    """PATCH: a field that is sent is saved as sent, and one that is left out follows RUL-6 (call 7)."""

    name: str | None = None
    organization_id: int | None = None
    contact_id: int | None = None
    stage: str | None = None
    value: int | None = None
    probability: int | None = None
    close_date: date | None = None

    @field_validator("probability")
    @classmethod
    def _probability_is_needed(cls, value: int | None) -> int:
        if value is None:
            raise ValueError("Enter a probability from 0 to 100.")
        return value


class DealOut(BaseModel):
    id: int
    organization_id: int
    organization_name: str
    contact_id: int
    contact_name: str
    name: str
    stage: str
    value: int
    probability: int
    close_date: date | None
    position: int
    created_at: UtcTimestamp
    updated_at: UtcTimestamp
    added_by: AddedBy


class DealMove(BaseModel):
    stage: str
    index: int = Field(ge=0)

    @field_validator("stage")
    @classmethod
    def _stage(cls, value: str) -> str:
        if value not in STAGE_KEYS:
            raise ValueError("Choose a stage.")
        return value


class MoveResult(BaseModel):
    """The moved deal and what the move did on its own, for the toast (PIP-8)."""

    deal: DealOut
    stage_changed: bool
    close_date_set: bool
    became_customer: bool
    contact_name: str


class DealDeleteImpact(BaseModel):
    activities: int
