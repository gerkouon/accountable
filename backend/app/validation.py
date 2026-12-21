"""Small helpers for the request models, so every area words its field errors the same way."""

from __future__ import annotations

import re

# example.com, www.example.com or https://example.com/path. The spec accepts a bare domain.
WEB_ADDRESS = re.compile(r"^(https?://)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(:\d+)?(/\S*)?$", re.IGNORECASE)
EMAIL_ADDRESS = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def trimmed(value):
    """Text is trimmed before it is saved. Anything that isn't text is left for the type check."""
    return value.strip() if isinstance(value, str) else value


def required_text(value: str | None, *, missing: str, label: str, max_length: int) -> str:
    value = trimmed(value)
    if not value:
        raise ValueError(missing)
    if len(value) > max_length:
        raise ValueError(f"{label} can be up to {max_length:,} characters.")
    return value


def optional_text(value: str | None, *, label: str, max_length: int) -> str | None:
    value = trimmed(value)
    if not value:
        return None
    if len(value) > max_length:
        raise ValueError(f"{label} can be up to {max_length:,} characters.")
    return value
