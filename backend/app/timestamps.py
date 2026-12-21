"""Timestamps are stored as naive UTC and sent as ISO 8601 with a Z (plan, call 14)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated

from pydantic import PlainSerializer


def to_utc_naive(value: datetime) -> datetime:
    """Any datetime to naive UTC. A naive value is taken as UTC already."""
    if value.tzinfo is not None:
        value = value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


def iso_z(value: datetime) -> str:
    return to_utc_naive(value).replace(microsecond=0).isoformat() + "Z"


# For response models: the value goes out as `2026-06-15T09:30:00Z`.
UtcTimestamp = Annotated[datetime, PlainSerializer(iso_z, return_type=str)]

