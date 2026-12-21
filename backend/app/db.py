"""The engine, and one connection for each request (plan, call 17)."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import Connection, Engine, create_engine, event


def make_engine(path: Path) -> Engine:
    """An engine for the SQLite file: foreign keys on, WAL, and a wait when the file is busy."""
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(f"sqlite:///{path.as_posix()}", connect_args={"check_same_thread": False, "timeout": 5})

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_connection, _record):  # noqa: ANN001
        # Take over transaction control from the driver so BEGIN and COMMIT happen when SQLAlchemy says.
        dbapi_connection.isolation_level = None
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys = ON")
        cursor.execute("PRAGMA journal_mode = WAL")
        cursor.execute("PRAGMA busy_timeout = 5000")
        cursor.close()

    @event.listens_for(engine, "begin")
    def _on_begin(connection):  # noqa: ANN001
        connection.exec_driver_sql("BEGIN")

    return engine


def get_conn(request: Request) -> Iterator[Connection]:
    """One connection for the request, inside one transaction: commit on success, roll back on an error."""
    engine: Engine = request.app.state.engine
    with engine.connect() as conn:
        with conn.begin():
            yield conn


# `scope="function"` ends the transaction before the response goes out, so a client that
# reads straight after a write always sees it.
Conn = Annotated[Connection, Depends(get_conn, scope="function")]
