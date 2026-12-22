"""GET /api/meta: today, now, the team time zone and the stages. The browser reads today from here."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Request
from pydantic import BaseModel

from app.deals.stages import STAGES
from app.timestamps import UtcTimestamp

router = APIRouter(prefix="/api")


class StageOut(BaseModel):
    key: str
    name: str
    usual_probability: int
    open: bool


class MetaOut(BaseModel):
    today: date
    now: UtcTimestamp
    time_zone: str
    stages: list[StageOut]


@router.get("/meta", response_model=MetaOut)
def get_meta(request: Request) -> MetaOut:
    settings = request.app.state.settings
    return MetaOut(
        today=settings.today(),
        now=settings.now(),
        time_zone=settings.time_zone.key,
        stages=[
            StageOut(key=s.key, name=s.name, usual_probability=s.usual_probability, open=s.open)
            for s in STAGES
        ],
    )
