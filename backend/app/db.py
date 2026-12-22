"""The engine, and one connection and one transaction for each request."""

from __future__ import annotations

from collections.abc import Generator, Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import Connection, Engine, create_engine, event, func, make_url, select

from app.config import Settings

# Postgres advisory locks are known by a number. Any one will do, as long as only this app uses it.
WRITE_LOCK = 4_270_114


def make_engine(path: Path) -> Engine:
    """An engine for the SQLite file: foreign keys on, WAL, and a wait when the file is busy."""
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        f"sqlite:///{path.as_posix()}", connect_args={"check_same_thread": False, "timeout": 5}
    )

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_connection, _record):
        # Take over transaction control from the driver so BEGIN and COMMIT happen when SQLAlchemy says.
        dbapi_connection.isolation_level = None
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys = ON")
        cursor.execute("PRAGMA journal_mode = WAL")
        cursor.execute("PRAGMA busy_timeout = 5000")
        cursor.close()

    @event.listens_for(engine, "begin")
    def _on_begin(connection):
        connection.exec_driver_sql(connection.get_execution_options().get("begin_with", "BEGIN"))

    return engine


def make_postgres_engine(url: str) -> Engine:
    """An engine for Postgres on Supabase, from the connection string as Supabase shows it."""
    return create_engine(make_url(url).set(drivername="postgresql+psycopg"), pool_pre_ping=True)


def engine_for(settings: Settings) -> Engine:
    if settings.database_url:
        return make_postgres_engine(settings.database_url)
    return make_engine(settings.db_path)


@contextmanager
def transaction(engine: Engine, *, writes: bool) -> Generator[Connection]:
    """Commit on success, roll back on an error. A transaction that writes waits for any other first.

    SQLite takes the write lock before it reads. Without that, two changes at once both read, and the
    second is refused with "database is locked" instead of waiting. Postgres takes an advisory lock,
    so two people's changes can't mix up the order of the cards.
    """
    with engine.connect() as conn:
        if writes:
            conn = conn.execution_options(begin_with="BEGIN IMMEDIATE")
        with conn.begin():
            if writes and conn.dialect.name == "postgresql":
                conn.execute(select(func.pg_advisory_xact_lock(WRITE_LOCK)))
            yield conn


def get_conn(request: Request) -> Iterator[Connection]:
    writes = request.method not in ("GET", "HEAD", "OPTIONS")
    with transaction(request.app.state.engine, writes=writes) as conn:
        yield conn


# `scope="function"` ends the transaction before the response goes out, so a client that
# reads straight after a write always sees it.
Conn = Annotated[Connection, Depends(get_conn, scope="function")]
