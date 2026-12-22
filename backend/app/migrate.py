"""Database migrations. The app runs them when it starts (RUN-9), and so does `npm run seed`."""

from __future__ import annotations

from typing import TextIO

from alembic import command
from alembic.config import Config
from sqlalchemy import Connection, inspect

from app.config import REPO_ROOT
from app.tables import metadata

MIGRATIONS = REPO_ROOT / "backend" / "migrations"
BEFORE_MIGRATIONS = "0001"  # what a database made before there were migrations holds


def alembic_config(*, output: TextIO | None = None) -> Config:
    config = Config(output_buffer=output)
    config.set_main_option("script_location", MIGRATIONS.as_posix().replace("%", "%%"))
    return config


def upgrade(conn: Connection) -> bool:
    """Create the tables, or bring them up to date without losing data, in the caller's transaction.

    Returns True when the database had none of the app's tables.
    """
    existing = set(inspect(conn).get_table_names())
    is_new = existing.isdisjoint(metadata.tables)
    config = alembic_config()
    config.attributes["connection"] = conn
    if not is_new and "alembic_version" not in existing:
        command.stamp(config, BEFORE_MIGRATIONS)
    command.upgrade(config, "head")
    return is_new
