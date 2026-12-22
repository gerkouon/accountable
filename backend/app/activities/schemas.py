from __future__ import annotations

from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, ValidationError, field_validator

from app.auth.names import AddedBy
from app.timestamps import UtcTimestamp
from app.validation import required_text

# The three kinds a person logs. `stage_move` and `became_customer` are written by the app (RUL-6).
LOGGED_KINDS = ("note", "call", "email")


class _ActivityFields(BaseModel):
    # An activity belongs to the contact or deal in the address, so a body that names another parent is refused.
    model_config = ConfigDict(extra="forbid")

    @field_validator("kind", check_fields=False)
    @classmethod
    def _kind(cls, value: Any) -> str:
        if value not in LOGGED_KINDS:
            raise ValueError("Choose a type.")
        return value

    @field_validator("description", check_fields=False)
    @classmethod
    def _description(cls, value: Any) -> str:
        return required_text(
            value, missing="Enter a description.", label="Description", max_length=2000
        )

    @field_validator("occurred_at", mode="wrap", check_fields=False)
    @classmethod
    def _when(cls, value: Any, handler: Any) -> datetime | None:
        if value is None:
            return None
        try:
            return handler(value)
        except ValidationError:
            raise ValueError("Choose a valid time.") from None

    @field_validator("follow_up_date", mode="wrap", check_fields=False)
    @classmethod
    def _follow_up_date(cls, value: Any, handler: Any) -> date | None:
        if value is None or (isinstance(value, str) and not value.strip()):
            return None
        try:
            return handler(value)
        except ValidationError:
            raise ValueError("Enter a valid date.") from None


class ActivityCreate(_ActivityFields):
    kind: str
    description: str
    # Left out, it is now (spec 1.2: "Starts as now").
    occurred_at: datetime | None = None
    follow_up_date: date | None = None


class ActivityUpdate(_ActivityFields):
    """PATCH: what is sent is saved as sent. The parent can't be changed, so it isn't a field."""

    kind: str | None = None
    description: str | None = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    follow_up_done: bool | None = None

    @field_validator("kind", "description", mode="before")
    @classmethod
    def _not_blank(cls, value: Any, info: Any) -> Any:
        if value is None:
            raise ValueError(
                "Choose a type." if info.field_name == "kind" else "Enter a description."
            )
        return value

    @field_validator("follow_up_done")
    @classmethod
    def _done_is_yes_or_no(cls, value: bool | None) -> bool:
        if value is None:
            raise ValueError("Choose done or not done.")
        return value

    @field_validator("occurred_at", mode="after")
    @classmethod
    def _when_is_needed(cls, value: datetime | None) -> datetime:
        if value is None:
            raise ValueError("Choose when it happened.")
        return value


class EntryOut(BaseModel):
    """One line of a timeline: a note, call or email, or an entry the app wrote (RUL-6)."""

    id: int
    kind: str
    description: str
    occurred_at: UtcTimestamp
    follow_up_date: date | None
    follow_up_done: bool
    contact_id: int | None
    deal_id: int | None
    # Set for entries on a deal, so a contact's timeline can name the deal and link to it (DET-6).
    deal_name: str | None
    from_stage: str | None
    to_stage: str | None
    # False for the entries the app wrote: they show no edit and no delete (DET-7).
    editable: bool
    # When it was logged, which `occurred_at` need not be, and by whom (AUTH-9).
    created_at: UtcTimestamp
    added_by: AddedBy


class _AboutFields(BaseModel):
    """What a dashboard list says an entry is about: the deal or the contact, and the organization (DSH-6, DSH-7)."""

    id: int
    kind: str
    description: str
    contact_id: int | None
    deal_id: int | None
    # The deal's name for an entry on a deal, the contact's name for one on a contact.
    subject: str
    organization: str
    created_at: UtcTimestamp
    added_by: AddedBy


class FollowUpOut(_AboutFields):
    """A follow-up that isn't done, due before the end of the window (DSH-6)."""

    follow_up_date: date


class RecentOut(_AboutFields):
    """One of the latest entries of any kind (DSH-7)."""

    occurred_at: UtcTimestamp
