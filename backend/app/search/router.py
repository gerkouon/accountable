from __future__ import annotations

from fastapi import APIRouter

from app.db import Conn
from app.search import service
from app.search.schemas import SearchResults

router = APIRouter(prefix="/api/search", tags=["search"])


@router.get("", response_model=SearchResults)
def search(conn: Conn, q: str = ""):
    return service.search(conn, q)
