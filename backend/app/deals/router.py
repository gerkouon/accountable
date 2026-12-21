from __future__ import annotations

from fastapi import APIRouter, Response

from app.config import Now, Today
from app.db import Conn
from app.deals import service
from app.deals.schemas import (
    DealCreate,
    DealDeleteImpact,
    DealMove,
    DealOut,
    DealUpdate,
    MoveResult,
)

router = APIRouter(prefix="/api/deals", tags=["deals"])


@router.get("", response_model=list[DealOut])
def list_deals(conn: Conn):
    return service.list_deals(conn)


@router.post("", response_model=DealOut, status_code=201)
def create_deal(body: DealCreate, conn: Conn, now: Now, today: Today):
    return service.create_deal(conn, body.model_dump(), now, today)


@router.get("/{deal_id}", response_model=DealOut)
def get_deal(deal_id: int, conn: Conn):
    return service.get_deal(conn, deal_id)


@router.patch("/{deal_id}", response_model=DealOut)
def update_deal(deal_id: int, body: DealUpdate, conn: Conn, now: Now, today: Today):
    values = body.model_dump(include=body.model_fields_set)
    return service.update_deal(conn, deal_id, values, now, today)


@router.delete("/{deal_id}", status_code=204)
def delete_deal(deal_id: int, conn: Conn):
    service.delete_deal(conn, deal_id)
    return Response(status_code=204)


@router.get("/{deal_id}/delete-impact", response_model=DealDeleteImpact)
def delete_impact(deal_id: int, conn: Conn):
    return service.delete_impact(conn, deal_id)


@router.post("/{deal_id}/move", response_model=MoveResult)
def move_deal(deal_id: int, body: DealMove, conn: Conn, now: Now, today: Today):
    return service.move_deal(conn, deal_id, body.stage, body.index, now, today)
