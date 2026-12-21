"""Month windows for the dashboard (DSH-1, RUL-11). No database in this file, so tests need no fixtures."""

from __future__ import annotations

import calendar
from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class Month:
    key: str  # "2026-06"
    start: date  # the first day
    end: date  # the last day, inclusive


def month_window(today: date, months: int) -> list[Month]:
    """The last `months` calendar months, oldest first, including the month that today is in (so far)."""
    if months < 1:
        raise ValueError("A window has at least one month")
    current = today.year * 12 + (today.month - 1)
    window: list[Month] = []
    for back in range(months - 1, -1, -1):
        year, index = divmod(current - back, 12)
        month = index + 1
        last_day = calendar.monthrange(year, month)[1]
        window.append(
            Month(f"{year}-{month:02d}", date(year, month, 1), date(year, month, last_day))
        )
    return window
