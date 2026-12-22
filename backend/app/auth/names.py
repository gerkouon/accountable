"""A person's name and initials, worked out from their email (AUTH-7)."""

from __future__ import annotations

from typing import Annotated

from pydantic import BeforeValidator, Field

SAMPLE_DATA = "Sample data"


def _parts(email: str) -> list[str]:
    local = email.split("@")[0]
    return [part for part in local.split(".") if part] or [email]


def display_name(email: str) -> str:
    """`sam.lee@example.com` shows as Sam Lee."""
    return " ".join(part[0].upper() + part[1:] for part in _parts(email))


def initials(email: str) -> str:
    """The first letters of the first and last parts, or one letter for a name in one part."""
    parts = _parts(email)
    ends = parts[:1] if len(parts) == 1 else [parts[0], parts[-1]]
    return "".join(part[0].upper() for part in ends)


def added_by(email: str | None) -> str:
    """Records with nobody against them came from the sample data (SEED-9)."""
    return display_name(email) if email else SAMPLE_DATA


# For response models: `added_by: AddedBy` reads the row's `created_by` and sends a name.
AddedBy = Annotated[str, Field(validation_alias="created_by"), BeforeValidator(added_by)]
