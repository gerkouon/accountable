"""Every dashboard figure, worked out on the server (spec 2.4). The dashboard is the first area in the dependency order, so it
may read anything. It reads the deals and their stage moves straight from `tables.py` and does the sums in plain functions.
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Sequence
from datetime import date
from typing import Any, TypedDict

from sqlalchemy import Connection, Row, select

from app.activities import service as activities_service
from app.dashboard.periods import month_window
from app.deals.stages import (
    OPEN_STAGE_KEYS,
    STAGES,
    carried_on,
    expected_revenue,
    furthest_stage,
    is_late,
    stage_name,
)
from app.tables import activities, deals

# The funnel has a row for each of these, in this order. Lost is written under it as one total.
FUNNEL_KEYS = ("new", "qualified", "proposal", "negotiation", "won")


class MonthFigures(TypedDict):
    month: str
    revenue: int
    deals: int


def _moves_by_deal(conn: Connection) -> dict[int, list[tuple[str, str]]]:
    rows = conn.execute(
        select(activities.c.deal_id, activities.c.from_stage, activities.c.to_stage).where(
            activities.c.kind == "stage_move"
        )
    )
    moves: dict[int, list[tuple[str, str]]] = defaultdict(list)
    for deal_id, from_stage, to_stage in rows:
        moves[deal_id].append((from_stage, to_stage))
    return moves


def _funnel(
    all_deals: Sequence[Row], moves: dict[int, list[tuple[str, str]]]
) -> list[dict[str, Any]]:
    """DSH-5: for each stage, the deals that reached it or went past it, and their value."""
    reached = [
        (deal.value, furthest_stage(deal.stage, moves.get(deal.id, ()))) for deal in all_deals
    ]
    rows: list[dict[str, Any]] = []
    previous: int | None = None
    for index, key in enumerate(FUNNEL_KEYS):
        # `reached` holds keys no later than Won, so an earlier key is also a lower rank in FUNNEL_KEYS.
        values = [value for value, furthest in reached if FUNNEL_KEYS.index(furthest) >= index]
        total = sum(values)
        rows.append(
            {
                "stage": key,
                "name": stage_name(key),
                "deals": len(values),
                "value": total,
                "carried_on": None if previous is None else carried_on(total, previous),
            }
        )
        previous = total
    return rows


def build(conn: Connection, today: date, months: int) -> dict[str, Any]:
    all_deals = conn.execute(
        select(deals.c.id, deals.c.stage, deals.c.value, deals.c.probability, deals.c.close_date)
    ).all()
    open_deals = [deal for deal in all_deals if deal.stage in OPEN_STAGE_KEYS]

    window = month_window(today, months)
    by_month: list[MonthFigures] = [
        {
            "month": month.key,
            # RUL-11: a won deal counts in the calendar month of its close date.
            "revenue": sum(d.value for d in won_in_month),
            "deals": len(won_in_month),
        }
        for month in window
        for won_in_month in [
            [
                d
                for d in all_deals
                if d.stage == "won" and d.close_date and month.start <= d.close_date <= month.end
            ]
        ]
    ]

    lost = [deal for deal in all_deals if deal.stage == "lost"]
    follow_ups = activities_service.follow_ups(conn, today)

    return {
        "months": months,
        "tiles": {
            "open_value": sum(d.value for d in open_deals),
            "open_count": len(open_deals),
            "expected_revenue": expected_revenue((d.value, d.probability) for d in open_deals),
            "won_value": sum(month["revenue"] for month in by_month),
            "won_count": sum(month["deals"] for month in by_month),
            "overdue_follow_ups": activities_service.count_overdue(conn, today),
            "late_deals": sum(1 for d in open_deals if is_late(d.stage, d.close_date, today)),
        },
        "by_month": by_month,
        "pipeline": [
            {
                "stage": stage.key,
                "name": stage.name,
                "deals": len(in_stage),
                "value": sum(d.value for d in in_stage),
                "expected": expected_revenue((d.value, d.probability) for d in in_stage),
            }
            for stage in STAGES
            if stage.open
            for in_stage in [[d for d in open_deals if d.stage == stage.key]]
        ],
        "funnel": _funnel(all_deals, _moves_by_deal(conn)),
        "lost": {"deals": len(lost), "value": sum(d.value for d in lost)},
        "followups": follow_ups,
        "recent": activities_service.recent(conn),
    }
