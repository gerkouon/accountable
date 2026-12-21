"""POST /api/test/reset. Included only when ACCOUNTABLE_TEST_MODE=1 (spec 2.3)."""

from __future__ import annotations

from fastapi import APIRouter, Request

from app.db import Conn
from app.seed.generate import reset

router = APIRouter(prefix="/api/test")


@router.post("/reset")
def reset_data(request: Request, conn: Conn) -> dict[str, int]:
    """Reload the sample data. The end-to-end tests call this before every test."""
    settings = request.app.state.settings
    return reset(conn, settings.today(), settings.now())
