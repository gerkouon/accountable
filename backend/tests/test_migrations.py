"""RUN-2 and RUN-9: migrations create the tables and bring an old database up to date."""

from __future__ import annotations

import io
from datetime import datetime
from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import CheckConstraint, Engine, func, insert, inspect, select, text
from sqlalchemy.dialects import postgresql

from app import tables
from app.config import Settings, load_settings
from app.db import make_engine, transaction
from app.main import create_app, prepare_database
from app.migrate import alembic_config, upgrade
from app.seed.generate import sequence_moves
from tests.conftest import api_client

APP_TABLES = ("organizations", "contacts", "deals", "activities")


@pytest.fixture
def engine(tmp_path: Path):
    engine = make_engine(tmp_path / "migrate.db")
    yield engine
    engine.dispose()


def table_names(engine: Engine) -> set[str]:
    return set(inspect(engine).get_table_names())


def version(engine: Engine) -> str:
    with engine.connect() as conn:
        return conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one()


def run_upgrade(engine: Engine) -> bool:
    with transaction(engine, writes=True) as conn:
        return upgrade(conn)


def make_one_from_before_migrations(engine: Engine) -> None:
    """The four tables of the MVP, with a row in one, and no record of any migration."""
    config = alembic_config()
    with transaction(engine, writes=True) as conn:
        config.attributes["connection"] = conn
        command.upgrade(config, "0001")
        conn.execute(text("DROP TABLE alembic_version"))
        conn.execute(
            text(
                "INSERT INTO organizations (name, created_at, updated_at) "
                "VALUES ('Old Friends Ltd', '2026-01-05 09:00:00', '2026-01-05 09:00:00')"
            )
        )


def test_run9_a_database_with_no_tables_gets_them_all(engine: Engine):
    assert run_upgrade(engine) is True
    assert table_names(engine) == {*APP_TABLES, "alembic_version"}
    assert version(engine) == "0002"
    # Running them again changes nothing, and says the tables were there.
    assert run_upgrade(engine) is False


def test_run9_a_database_from_before_sign_in_is_brought_up_to_date_with_its_rows(
    test_environment: Path,
):
    old = make_engine(test_environment)
    make_one_from_before_migrations(old)
    old.dispose()

    with api_client(create_app()) as client:
        [organization] = client.get("/api/organizations").json()
        assert organization["name"] == "Old Friends Ltd"
        assert organization["added_by"] == "Sample data"
        assert client.post("/api/organizations", json={"name": "New"}).status_code == 201
    upgraded = make_engine(test_environment)
    assert version(upgraded) == "0002"
    upgraded.dispose()


def test_run2_an_interrupted_first_start_leaves_no_tables_and_is_tried_again(
    engine: Engine, monkeypatch: pytest.MonkeyPatch
):
    def interrupted(*_args):
        raise RuntimeError("stopped half way")

    settings = load_settings()
    with monkeypatch.context() as patched:
        patched.setattr("app.main.reset", interrupted)
        with pytest.raises(RuntimeError):
            prepare_database(engine, settings, fill_if_new=True)
    assert table_names(engine) == set()

    prepare_database(engine, settings, fill_if_new=True)
    with engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(tables.deals)).scalar_one() == 48


def test_run2_tables_that_exist_but_are_empty_are_left_empty(engine: Engine):
    run_upgrade(engine)
    prepare_database(engine, Settings(db_path=Path("unused")), fill_if_new=True)
    with engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(tables.deals)).scalar_one() == 0


def test_run9_the_migrations_give_the_tables_the_code_describes(engine: Engine):
    run_upgrade(engine)
    with engine.connect() as conn:
        assert compare_metadata(MigrationContext.configure(conn), tables.metadata) == []
    # Alembic doesn't compare checks, so they are compared here.
    for table in tables.metadata.tables.values():
        written = {
            constraint.name: str(constraint.sqltext)
            for constraint in table.constraints
            if isinstance(constraint, CheckConstraint) and constraint.name
        }
        built = {
            constraint["name"]: constraint["sqltext"]
            for constraint in inspect(engine).get_check_constraints(table.name)
        }
        assert built == written, table.name


def test_run9_an_activity_can_be_done_only_with_a_follow_up_date(engine: Engine):
    run_upgrade(engine)
    now = datetime(2026, 6, 15, 9, 0)
    with engine.begin() as conn:
        conn.execute(insert(tables.organizations).values(name="A", created_at=now, updated_at=now))
        conn.execute(
            insert(tables.contacts).values(
                organization_id=1, name="B", created_at=now, updated_at=now
            )
        )
    done_with_no_date = insert(tables.activities).values(
        kind="note",
        contact_id=1,
        description="x",
        occurred_at=now,
        created_at=now,
        follow_up_done=True,
    )
    refused = pytest.raises(Exception, match="ck_activities_done_needs_follow_up")
    with refused, engine.begin() as conn:
        conn.execute(done_with_no_date)


def test_run9_the_postgres_sql_closes_every_table_and_has_a_valid_done_check():
    output = io.StringIO()
    command.upgrade(alembic_config(output=output), "head", sql=True)
    sql = output.getvalue()
    for table in (*APP_TABLES, "alembic_version"):
        assert f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY" in sql
    assert "CREATE POLICY" not in sql
    assert "CHECK (NOT follow_up_done OR follow_up_date IS NOT NULL)" in sql
    assert "follow_up_done BOOLEAN DEFAULT false" in sql


def test_run2_on_postgres_the_id_counters_are_moved_past_the_sample_rows():
    moves = [statement.compile(dialect=postgresql.dialect()) for statement in sequence_moves()]
    assert len(moves) == len(APP_TABLES)
    for table, move in zip(APP_TABLES, moves, strict=True):
        assert "setval(pg_get_serial_sequence(" in str(move)
        assert f"max({table}.id)" in str(move)
        assert list(move.params.values()) == [table, "id"]
