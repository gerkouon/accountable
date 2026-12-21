from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter
from pydantic import AfterValidator

from app.config import Today
from app.dashboard import service
from app.dashboard.schemas import DashboardOut
from app.db import Conn

router = APIRouter(tags=["dashboard"])

WINDOWS = (3, 6, 12)


def _a_window(months: int) -> int:
    # A query value arrives as text, which a `Literal[3, 6, 12]` would not turn into a number.
    if months not in WINDOWS:
        raise ValueError("Choose 3, 6 or 12 months.")
    return months


@router.get("/api/dashboard", response_model=DashboardOut)
def dashboard(conn: Conn, today: Today, months: Annotated[int, AfterValidator(_a_window)] = 6):
    return service.build(conn, today, months)
