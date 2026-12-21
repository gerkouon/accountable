from __future__ import annotations

from pydantic import BaseModel

from app.activities.schemas import FollowUpOut, RecentOut


class Tiles(BaseModel):
    open_value: int
    open_count: int
    expected_revenue: int
    won_value: int
    won_count: int
    overdue_follow_ups: int
    late_deals: int


class MonthFigures(BaseModel):
    """One calendar month of the window. Months with nothing in them are zero (DSH-3)."""

    month: str  # "2026-06"
    revenue: int
    deals: int


class PipelineStage(BaseModel):
    stage: str
    name: str
    deals: int
    value: int
    expected: int


class FunnelStage(BaseModel):
    stage: str
    name: str
    deals: int
    value: int
    # This stage's value as a share of the one before, in whole percent. None for the first stage, or when the one before is empty.
    carried_on: int | None


class Lost(BaseModel):
    deals: int
    value: int


class DashboardOut(BaseModel):
    months: int
    tiles: Tiles
    by_month: list[MonthFigures]
    pipeline: list[PipelineStage]
    funnel: list[FunnelStage]
    lost: Lost
    followups: list[FollowUpOut]
    recent: list[RecentOut]
