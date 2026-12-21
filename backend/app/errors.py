"""Errors the services raise. `main.py` turns them into 409 and 404 responses."""

from __future__ import annotations

from typing import Any


class RuleBroken(Exception):
    """A business rule refused the change. Carries the deals or counts the screen should show."""

    def __init__(self, detail: str, **extra: Any) -> None:
        super().__init__(detail)
        self.detail = detail
        self.extra = extra

    def body(self) -> dict[str, Any]:
        return {"detail": self.detail, **self.extra}


class NotFound(Exception):
    def __init__(self, detail: str = "Not found") -> None:
        super().__init__(detail)
        self.detail = detail


class FieldInvalid(Exception):
    """A value that passed the type check but that the data refuses, such as an organization that doesn't exist.

    It answers 422 in the same shape as the request checks, so the form shows it next to the field.
    """

    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field
        self.message = message
