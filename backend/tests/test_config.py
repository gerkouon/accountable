"""RUN-5 and the calls about test mode, the clock, the database path and rollback."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import insert, select, text

from app import tables
from app.config import DEFAULT_DB_PATH, REPO_ROOT, ConfigError, load_settings
from app.db import Conn
from app.errors import RuleBroken
from app.main import create_app
from tests.conftest import BASE_URL, bearer, fastapi_app

BERLIN = ZoneInfo("Europe/Berlin")
# A normal run needs these. Nothing is fetched from them until a token is checked.
SIGN_IN = {"SUPABASE_URL": "http://supabase.invalid", "SUPABASE_PUBLISHABLE_KEY": "test-key"}


def test_run5_fixed_date_applies_only_in_test_mode(tmp_path: Path):
    env = {"ACCOUNTABLE_DB": str(tmp_path / "a.db"), "ACCOUNTABLE_TODAY": "2026-06-15"}
    assert load_settings({**env, "ACCOUNTABLE_TEST_MODE": "1"}).today() == date(2026, 6, 15)
    # Without test mode the variable is ignored, so the real date applies.
    assert load_settings(env).fixed_today is None
    assert load_settings(env).today() == datetime.now(BERLIN).date()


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
    assert now.astimezone(BERLIN).date() == date(2026, 6, 15)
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
    assert datetime.fromisoformat(body["now"]).astimezone(BERLIN).date() == date(2026, 6, 15)
    assert body["now"].endswith("Z")
    assert body["time_zone"] == "Europe/Berlin"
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
    with TestClient(create_app(settings), base_url=BASE_URL, headers=bearer()) as test_client:
        assert test_client.post("/api/test/reset").status_code == 200
    # Outside test mode the route is not there at all.
    plain_db = tmp_path / "p.db"
    plain = load_settings({"ACCOUNTABLE_DB": str(plain_db), **SIGN_IN})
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


# --- RUN-7, RUN-5 and RUN-1: the settings and .env -----------------------------------------------

SUPABASE = {
    "DATABASE_URL": "postgresql://user:password@db.invalid:5432/postgres",
    "SUPABASE_URL": "https://project.supabase.invalid",
    "SUPABASE_PUBLISHABLE_KEY": "publishable",
}


def write_env_file(folder: Path, values: dict[str, str]) -> Path:
    path = folder / "settings.env"
    path.write_text("".join(f'{name}="{value}"\n' for name, value in values.items()))
    return path


def test_run7_the_settings_come_from_the_environment_and_from_the_env_file(tmp_path: Path):
    env_file = write_env_file(tmp_path, SUPABASE)
    from_file = load_settings({}, env_file)
    assert from_file.database_url == SUPABASE["DATABASE_URL"]
    assert from_file.supabase_url == SUPABASE["SUPABASE_URL"]
    assert from_file.supabase_publishable_key == "publishable"
    assert from_file.missing_sign_in_settings() == []
    # The environment wins.
    both = load_settings({"SUPABASE_URL": "https://other.invalid"}, env_file)
    assert both.supabase_url == "https://other.invalid"
    assert "password" not in repr(from_file)


def test_run7_with_no_env_file_there_is_no_database_address(tmp_path: Path):
    settings = load_settings({}, tmp_path / "missing.env")
    assert settings.database_url is None and settings.supabase_url is None


def test_run5_test_mode_ignores_the_env_file_and_the_database_and_sign_in_settings(
    tmp_path: Path,
):
    env_file = write_env_file(tmp_path, SUPABASE)
    environment = {
        "ACCOUNTABLE_TEST_MODE": "1",
        "ACCOUNTABLE_DB": str(tmp_path / "a.db"),
        **SUPABASE,
    }
    settings = load_settings(environment, env_file)
    assert settings.database_url is None
    assert settings.supabase_url is None and settings.supabase_publishable_key is None


COPILOT = {"OPENROUTER_API_KEY": "sk-or-secret", "COPILOT_MODEL": "some/model:free"}


def test_cpl14_the_copilot_settings_come_from_the_env_file_and_have_a_default(tmp_path: Path):
    settings = load_settings({}, write_env_file(tmp_path, COPILOT))
    assert settings.openrouter_api_key == "sk-or-secret"
    assert settings.copilot_model == "some/model:free"
    assert "sk-or-secret" not in repr(settings)
    unset = load_settings({}, tmp_path / "missing.env")
    assert unset.openrouter_api_key is None and unset.copilot_model == "openrouter/free"


def test_cpl14_test_mode_ignores_a_real_key(tmp_path: Path):
    environment = {
        "ACCOUNTABLE_TEST_MODE": "1",
        "ACCOUNTABLE_DB": str(tmp_path / "a.db"),
        **COPILOT,
    }
    settings = load_settings(environment, write_env_file(tmp_path, COPILOT))
    assert settings.openrouter_api_key is None and settings.copilot_model == "openrouter/free"


def test_run1_a_normal_start_without_the_sign_in_settings_names_them_and_changes_nothing(
    tmp_path: Path,
):
    db_path = tmp_path / "a.db"
    with pytest.raises(ConfigError, match="SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY"):
        create_app(load_settings({"ACCOUNTABLE_DB": str(db_path)}))
    with pytest.raises(ConfigError, match="Set SUPABASE_PUBLISHABLE_KEY"):
        create_app(load_settings({"ACCOUNTABLE_DB": str(db_path), "SUPABASE_URL": "https://x"}))
    assert not db_path.exists()


# --- RUN-8: the team time zone --------------------------------------------------------------------


def at_moment(monkeypatch: pytest.MonkeyPatch, moment: str) -> None:
    """Make the clock in the settings read this UTC moment."""
    frozen = datetime.fromisoformat(moment)

    class Frozen(datetime):
        @classmethod
        def now(cls, tz=None):
            return frozen.astimezone(tz)

    monkeypatch.setattr("app.config.datetime", Frozen)


@pytest.mark.parametrize(
    ("utc", "today"),
    [
        ("2026-06-30T21:59:00Z", date(2026, 6, 30)),
        ("2026-06-30T22:00:00Z", date(2026, 7, 1)),  # summer: Berlin is two hours ahead
        ("2026-12-31T23:00:00Z", date(2027, 1, 1)),  # winter: one hour
        ("2026-03-28T23:30:00Z", date(2026, 3, 29)),  # the day the clocks go forward
        ("2026-03-29T22:30:00Z", date(2026, 3, 30)),
        ("2026-10-24T22:30:00Z", date(2026, 10, 25)),  # and back
        ("2026-10-25T22:30:00Z", date(2026, 10, 25)),
    ],
)
def test_run8_today_is_the_date_in_the_team_time_zone(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, utc: str, today: date
):
    at_moment(monkeypatch, utc)
    assert load_settings({"ACCOUNTABLE_DB": str(tmp_path / "a.db")}).today() == today


@pytest.mark.parametrize("fixed", ["2026-06-15", "2026-03-29", "2026-10-25"])
@pytest.mark.parametrize("utc", ["2026-05-01T22:30:00Z", "2026-05-01T00:30:00Z"])
def test_run8_the_fixed_test_date_is_a_team_date_at_any_time_of_day(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, utc: str, fixed: str
):
    at_moment(monkeypatch, utc)
    settings = load_settings(
        {
            "ACCOUNTABLE_DB": str(tmp_path / "a.db"),
            "ACCOUNTABLE_TEST_MODE": "1",
            "ACCOUNTABLE_TODAY": fixed,
        }
    )
    assert settings.now().astimezone(BERLIN).date() == date.fromisoformat(fixed)


def test_run8_the_time_zone_is_a_setting(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    at_moment(monkeypatch, "2026-06-30T22:30:00Z")
    environment = {"ACCOUNTABLE_DB": str(tmp_path / "a.db")}
    new_york = load_settings({**environment, "ACCOUNTABLE_TIME_ZONE": "America/New_York"})
    assert new_york.today() == date(2026, 6, 30)
    with pytest.raises(ConfigError, match="ACCOUNTABLE_TIME_ZONE"):
        load_settings({**environment, "ACCOUNTABLE_TIME_ZONE": "Mars/Olympus"})
