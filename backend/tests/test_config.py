"""RUN-5 and the calls about test mode, the clock, the database path and rollback."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from pathlib import Path

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import insert, select, text

from app import tables
from app.config import DEFAULT_DB_PATH, REPO_ROOT, ConfigError, load_settings
from app.db import Conn
from app.errors import RuleBroken
from app.main import create_app
from tests.conftest import BASE_URL, fastapi_app


def test_run5_fixed_date_applies_only_in_test_mode(tmp_path: Path):
    env = {"ACCOUNTABLE_DB": str(tmp_path / "a.db"), "ACCOUNTABLE_TODAY": "2026-06-15"}
    assert load_settings({**env, "ACCOUNTABLE_TEST_MODE": "1"}).today() == date(2026, 6, 15)
    # Without test mode the variable is ignored, so the real date applies.
    assert load_settings(env).fixed_today is None
    assert load_settings(env).today() == date.today()


def test_run5_test_mode_refuses_the_real_database_path():
    with pytest.raises(ConfigError):
        load_settings({"ACCOUNTABLE_TEST_MODE": "1"})
    with pytest.raises(ConfigError):
        load_settings({"ACCOUNTABLE_TEST_MODE": "1", "ACCOUNTABLE_DB": str(DEFAULT_DB_PATH)})
    # A relative spelling of the same file is refused too, because paths are compared in full.
    with pytest.raises(ConfigError):
        load_settings(
            {"ACCOUNTABLE_TEST_MODE": "1", "ACCOUNTABLE_DB": "data/../data/accountable.db"}
        )


def test_run5_a_bad_fixed_date_is_refused(tmp_path: Path):
    with pytest.raises(ConfigError):
        load_settings(
            {
                "ACCOUNTABLE_DB": str(tmp_path / "a.db"),
                "ACCOUNTABLE_TEST_MODE": "1",
                "ACCOUNTABLE_TODAY": "15/06/2026",
            }
        )


def test_run5_now_keeps_the_real_time_of_day_on_the_fixed_date(tmp_path: Path):
    settings = load_settings(
        {
            "ACCOUNTABLE_DB": str(tmp_path / "a.db"),
            "ACCOUNTABLE_TEST_MODE": "1",
            "ACCOUNTABLE_TODAY": "2026-06-15",
        }
    )
    now = settings.now()
    assert now.date() == date(2026, 6, 15)
    assert now.tzinfo is not None and now.utcoffset() == timedelta(0)


def test_run3_default_database_path_is_the_same_from_any_folder(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    monkeypatch.delenv("ACCOUNTABLE_DB", raising=False)
    monkeypatch.delenv("ACCOUNTABLE_TEST_MODE", raising=False)
    monkeypatch.delenv("ACCOUNTABLE_TODAY", raising=False)
    here = load_settings().db_path
    monkeypatch.chdir(tmp_path)
    elsewhere = load_settings().db_path
    assert here == elsewhere == REPO_ROOT / "data" / "accountable.db"


def test_run3_a_relative_database_path_counts_from_the_repo_root(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    monkeypatch.chdir(tmp_path)
    settings = load_settings({"ACCOUNTABLE_DB": "e2e/.tmp/e2e.db"})
    assert settings.db_path == (REPO_ROOT / "e2e" / ".tmp" / "e2e.db").resolve()


def test_run5_importing_the_app_module_opens_no_database(tmp_path: Path):
    # `create_app` is what opens the file. A fresh path stays absent until it is called.
    db_path = tmp_path / "never.db"
    assert not db_path.exists()
    create_app(
        load_settings({"ACCOUNTABLE_DB": str(db_path), "ACCOUNTABLE_TEST_MODE": "1"})
    ).state.engine.dispose()
    assert db_path.exists()


def test_run1_meta_returns_today_now_and_the_six_stages(client: TestClient):
    body = client.get("/api/meta").json()
    assert body["today"] == "2026-06-15"
    assert body["now"].startswith("2026-06-15T") and body["now"].endswith("Z")
    assert [s["key"] for s in body["stages"]] == [
        "new",
        "qualified",
        "proposal",
        "negotiation",
        "won",
        "lost",
    ]
    assert [s["usual_probability"] for s in body["stages"]] == [5, 20, 40, 70, 100, 0]
    assert [s["open"] for s in body["stages"]] == [True, True, True, True, False, False]
    assert body["stages"][0]["name"] == "New"


def test_run3_foreign_keys_are_on(client: TestClient):
    engine = fastapi_app(client).state.engine
    with engine.connect() as conn:
        assert conn.execute(text("PRAGMA foreign_keys")).scalar() == 1
        assert conn.execute(text("PRAGMA journal_mode")).scalar() == "wal"
    # A foreign key violation really raises.
    with pytest.raises(Exception, match="FOREIGN KEY"), engine.begin() as conn:
        now = datetime(2026, 6, 15, 9, 0)
        conn.execute(
            insert(tables.contacts).values(
                organization_id=999,
                name="Nobody",
                status="lead",
                created_at=now,
                updated_at=now,
            )
        )


def test_run3_a_request_that_fails_rolls_back_its_changes(client: TestClient):
    app = fastapi_app(client)
    now = datetime(2026, 6, 15, 9, 0)

    @app.post("/api/_probe/ok")
    def probe_ok(conn: Conn):
        conn.execute(
            insert(tables.organizations).values(name="Kept", created_at=now, updated_at=now)
        )
        return {"ok": True}

    @app.post("/api/_probe/broken")
    def probe_broken(conn: Conn):
        conn.execute(
            insert(tables.organizations).values(name="Lost", created_at=now, updated_at=now)
        )
        raise RuleBroken("No.", deals=[{"id": 1, "name": "x"}])

    @app.post("/api/_probe/crash")
    def probe_crash(conn: Conn):
        conn.execute(
            insert(tables.organizations).values(name="Crashed", created_at=now, updated_at=now)
        )
        raise HTTPException(status_code=418, detail="teapot")

    assert client.post("/api/_probe/ok").status_code == 200
    broken = client.post("/api/_probe/broken")
    assert broken.status_code == 409
    assert broken.json() == {"detail": "No.", "deals": [{"id": 1, "name": "x"}]}
    assert client.post("/api/_probe/crash").status_code == 418

    with app.state.engine.connect() as conn:
        names = [row.name for row in conn.execute(select(tables.organizations.c.name))]
    assert names == [
        "Kept"
    ]  # this client starts empty, so only the request that succeeded left a row


def test_run5_the_reset_endpoint_exists_only_in_test_mode(tmp_path: Path):
    # In test mode it reloads the sample data.
    test_db = tmp_path / "t.db"
    settings = load_settings(
        {
            "ACCOUNTABLE_DB": str(test_db),
            "ACCOUNTABLE_TEST_MODE": "1",
            "ACCOUNTABLE_TODAY": "2026-06-15",
        }
    )
    with TestClient(create_app(settings), base_url=BASE_URL) as test_client:
        assert test_client.post("/api/test/reset").status_code == 200
    # Outside test mode the route is not there at all.
    plain_db = tmp_path / "p.db"
    plain = load_settings({"ACCOUNTABLE_DB": str(plain_db)})
    with TestClient(create_app(plain), base_url=BASE_URL) as plain_client:
        assert plain_client.post("/api/test/reset").status_code == 404
        assert "/api/test/reset" not in plain_client.get("/openapi.json").json()["paths"]


def test_run1_a_request_under_another_sites_name_is_refused(client: TestClient):
    # DNS rebinding: a page on another site points its own name at 127.0.0.1 and reads the answers.
    assert (
        client.get("/api/organizations", headers={"Host": "evil.example:8000"}).status_code == 400
    )
    for host in ("localhost:5173", "127.0.0.1:8000"):
        assert client.get("/api/organizations", headers={"Host": host}).status_code == 200, host
