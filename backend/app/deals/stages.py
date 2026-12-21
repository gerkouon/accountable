"""The pipeline stages. No database in this file, so tests need no fixtures."""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class Stage:
    key: str
    name: str
    usual_probability: int
    open: bool


STAGES: tuple[Stage, ...] = (
    Stage("new", "New", 5, True),
    Stage("qualified", "Qualified", 20, True),
    Stage("proposal", "Proposal", 40, True),
    Stage("negotiation", "Negotiation", 70, True),
    Stage("won", "Won", 100, False),
    Stage("lost", "Lost", 0, False),
)

STAGE_KEYS: tuple[str, ...] = tuple(stage.key for stage in STAGES)
OPEN_STAGE_KEYS: tuple[str, ...] = tuple(stage.key for stage in STAGES if stage.open)
CLOSED_STAGE_KEYS: tuple[str, ...] = tuple(stage.key for stage in STAGES if not stage.open)
_BY_KEY = {stage.key: stage for stage in STAGES}


def stage(key: str) -> Stage:
    return _BY_KEY[key]


def stage_name(key: str) -> str:
    return _BY_KEY[key].name


def usual_probability(key: str) -> int:
    return _BY_KEY[key].usual_probability


def is_open(key: str) -> bool:
    return _BY_KEY[key].open


def is_late(stage_key: str, close_date: date | None, today: date) -> bool:
    """RUL-8: open, has a close date, and that date is before today. The browser works this out too (`lib/dates.ts`)."""
    return is_open(stage_key) and close_date is not None and close_date < today


def furthest_stage(current: str, moves: Iterable[tuple[str, str]] = ()) -> str:
    """DSH-5: the furthest open stage or Won a deal ever reached, for the funnel.

    It is the highest rank among the current stage and every `(from_stage, to_stage)` of its stage moves, leaving Lost out.
    A deal lost at Proposal reached Proposal. A deal created straight into Lost, or with no history at all, counts at New.
    """
    rank = {key: index for index, key in enumerate(STAGE_KEYS)}
    reached = [key for key in (current, *(key for move in moves for key in move)) if key != "lost"]
    return max(reached, key=rank.__getitem__, default="new")


def expected_revenue(deals: Iterable[tuple[int, int]]) -> int:
    """RUL-10: the sum of value times probability over `(value, probability)` pairs, rounded to whole dollars once, half up.

    Rounding each deal first would drift from this, so the sum is taken in hundredths of a dollar and rounded at the end.
    """
    hundredths = sum(value * probability for value, probability in deals)
    return (hundredths + 50) // 100


def carried_on(value: int, previous: int) -> int | None:
    """DSH-5: the share of the stage before's value that this stage kept, as a whole percent (half up). None when there was none."""
    if previous <= 0:
        return None
    return (value * 200 + previous) // (previous * 2)
