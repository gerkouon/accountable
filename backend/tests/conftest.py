"""Every test gets its own database file and the fixed date 2026-06-15 (a Monday).

Test clients are signed in as Sam Lee, with a token from the stand-in sign-in.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import date
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.auth.standin import issue_token
from app.config import load_settings
from app.main import create_app

FIXED_TODAY = "2026-06-15"
TODAY = date(2026, 6, 15)
BASE_URL = "http://127.0.0.1"  # the app answers to this computer's names only
SAM = "sam.lee@example.com"


def fastapi_app(client: TestClient) -> FastAPI:
    """The app behind a test client. `client.app` is typed as any ASGI app."""
    assert isinstance(client.app, FastAPI)
    return client.app


def bearer(person: str = SAM) -> dict[str, str]:
    return {"Authorization": f"Bearer {issue_token(person)}"}


def api_client(app: FastAPI, person: str = SAM) -> TestClient:
    """A test client that sends this person's sign-in with every call."""
    return TestClient(app, base_url=BASE_URL, headers=bearer(person))


@pytest.fixture(autouse=True)
def test_environment(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Point the app at a temporary database, in test mode, on the fixed date."""
    db_path = tmp_path / "test.db"
    monkeypatch.setattr("app.config.ENV_FILE", tmp_path / "no.env")
    monkeypatch.setenv("ACCOUNTABLE_DB", str(db_path))
    monkeypatch.setenv("ACCOUNTABLE_TEST_MODE", "1")
    monkeypatch.setenv("ACCOUNTABLE_TODAY", FIXED_TODAY)
    return db_path


@pytest.fixture
def empty_client(test_environment: Path) -> Iterator[TestClient]:
    """An app whose database file exists and has no rows (RUN-2: an empty file stays empty)."""
    test_environment.touch()
    with api_client(create_app()) as test_client:
        yield test_client


@pytest.fixture
def seeded_client() -> Iterator[TestClient]:
    """An app that started with no file, so it loaded the sample data."""
    with api_client(create_app()) as test_client:
        yield test_client


@pytest.fixture
def client(empty_client: TestClient) -> TestClient:
    """The default: no rows, so each test builds exactly the records it needs."""
    return empty_client


@pytest.fixture
def engine(seeded_client: TestClient) -> Engine:
    return fastapi_app(seeded_client).state.engine


@pytest.fixture
def settings():
    return load_settings()
