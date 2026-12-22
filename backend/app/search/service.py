"""Finds organizations, contacts and deals by name (SRCH-1 to SRCH-3).

Names are matched here and not in SQL: SQLite and Postgres don't agree on which letters are the same
in another case. With a few hundred records it can read all the names each time.
"""

from __future__ import annotations

import unicodedata
from typing import Any

from sqlalchemy import Connection, Select, select

from app.tables import contacts, deals, organizations

SHOWN = 5


def _folded(text: str) -> str:
    """Text as it is compared: without case, and with each accented letter written one way."""
    return unicodedata.normalize("NFC", text.casefold())


def _with_organization(table) -> Select:
    return select(table.c.id, table.c.name, organizations.c.name.label("organization_name")).join(
        organizations, table.c.organization_id == organizations.c.id
    )


def _matching(conn: Connection, names: Select, words: list[str]) -> dict[str, Any]:
    found = [
        row._asdict()
        for row in conn.execute(names)
        if words and all(word in _folded(row.name) for word in words)
    ]
    found.sort(key=lambda row: (_folded(row["name"]), row["id"]))
    return {"total": len(found), "items": found[:SHOWN]}


def search(conn: Connection, query: str) -> dict[str, Any]:
    words = _folded(query).split()
    return {
        "organizations": _matching(conn, select(organizations.c.id, organizations.c.name), words),
        "contacts": _matching(conn, _with_organization(contacts), words),
        "deals": _matching(conn, _with_organization(deals), words),
    }
