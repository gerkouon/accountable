"""Words for messages."""

from __future__ import annotations


def plural(count: int, singular: str) -> str:
    """`1 deal`, `2 deals`."""
    return f"{count} {singular}" if count == 1 else f"{count} {singular}s"
