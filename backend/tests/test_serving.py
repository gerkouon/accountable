"""RUN-10 and RUN-11: the built web app and the API from one address, and the start command."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import serve
from app.config import ConfigError, Settings, load_settings
from app.main import create_app
from tests.conftest import BASE_URL, api_client

PAGE = "<!doctype html><title>Accountable</title>"


@pytest.fixture
def built(tmp_path: Path) -> Path:
    """A folder shaped like the output of `npm run build`, beside a file that must stay private."""
    folder = tmp_path / "dist"
    (folder / "assets").mkdir(parents=True)
    (folder / "index.html").write_text(PAGE, encoding="utf-8")
    (folder / "assets" / "app.js").write_text("console.log('app')", encoding="utf-8")
    (folder / "favicon.txt").write_text("icon", encoding="utf-8")
    (tmp_path / "secret.txt").write_text("secret", encoding="utf-8")
    return folder


@pytest.fixture
def served(built: Path) -> Iterator[TestClient]:
    with api_client(create_app(web_app=built)) as client:
        yield client


@pytest.mark.parametrize("address", ["/", "/contacts/5", "/pipeline", "/no-such-page"])
def test_run10_every_page_address_serves_the_web_app_so_a_reload_works(
    served: TestClient, address: str
):
    response = served.get(address)
    assert response.status_code == 200 and response.text == PAGE
    assert response.headers["Cache-Control"] == "no-cache"


def test_run10_the_built_files_are_served_without_a_sign_in(served: TestClient):
    bare = {"Authorization": ""}
    assert served.get("/assets/app.js", headers=bare).text == "console.log('app')"
    assert served.get("/favicon.txt", headers=bare).text == "icon"
    assert served.get("/", headers=bare).status_code == 200
    assert served.get("/api/organizations", headers=bare).status_code == 401


@pytest.mark.parametrize("address", ["/api", "/api/nothing", "/api/organizations/1/nothing"])
def test_run10_an_unknown_api_address_stays_not_found(served: TestClient, address: str):
    assert served.get(address).status_code == 404


@pytest.mark.parametrize("address", ["/docs", "/redoc", "/openapi.json"])
def test_run11_the_served_app_does_not_list_its_routes(served: TestClient, address: str):
    response = served.get(address, headers={"Authorization": ""})
    assert response.text == PAGE


@pytest.mark.parametrize("address", ["/..%2Fsecret.txt", "/assets/..%2F..%2Fsecret.txt"])
def test_run10_nothing_outside_the_built_folder_is_served(served: TestClient, address: str):
    assert "secret" not in served.get(address).text


def test_run11_the_app_answers_to_its_render_name_and_no_other(tmp_path: Path):
    settings = load_settings(
        {
            "ACCOUNTABLE_DB": str(tmp_path / "a.db"),
            "ACCOUNTABLE_TEST_MODE": "1",
            "RENDER_EXTERNAL_HOSTNAME": "accountable.onrender.com",
        }
    )
    with TestClient(create_app(settings), base_url=BASE_URL) as client:

        def status(host: str) -> int:
            return client.get("/api/meta", headers={"Host": host}).status_code

        assert status("accountable.onrender.com") == 401  # let in, then asked to sign in
        assert status("localhost:8000") == 401
        assert status("evil.onrender.com") == 400


READY = Settings(db_path=Path("unused"), database_url="postgresql://example.invalid/db")


def test_run10_start_is_ready_with_a_database_and_a_build(built: Path):
    serve.check_ready(READY, built)


@pytest.mark.parametrize(
    ("settings", "message"),
    [
        (replace(READY, database_url=None), "DATABASE_URL"),
        (replace(READY, test_mode=True), "test mode"),
    ],
)
def test_run10_start_refuses_to_lose_data(built: Path, settings: Settings, message: str):
    with pytest.raises(ConfigError, match=message):
        serve.check_ready(settings, built)


def test_run10_start_refuses_without_a_build(tmp_path: Path):
    with pytest.raises(ConfigError, match="npm run build"):
        serve.check_ready(READY, tmp_path)


def test_run10_start_says_what_is_wrong_and_ends(capsys: pytest.CaptureFixture[str]):
    # The test environment is in test mode, which `npm start` refuses.
    assert serve.main() == 1
    assert "test mode" in capsys.readouterr().out


def test_run10_start_serves_on_this_computer_and_on_render_to_the_outside(
    built: Path, monkeypatch: pytest.MonkeyPatch
):
    served_at: list[tuple[str, int]] = []
    monkeypatch.setattr(serve, "WEB_APP", built)
    monkeypatch.setattr(serve, "create_app", lambda *_args, **_kwargs: object())
    monkeypatch.setattr(
        serve.uvicorn, "run", lambda _app, host, port: served_at.append((host, port))
    )
    monkeypatch.delenv("PORT", raising=False)
    monkeypatch.setattr(serve, "load_settings", lambda: READY)
    assert serve.main() == 0
    monkeypatch.setattr(
        serve, "load_settings", lambda: replace(READY, render_host="a.onrender.com")
    )
    monkeypatch.setenv("PORT", "10000")
    assert serve.main() == 0
    assert served_at == [("127.0.0.1", 8000), ("0.0.0.0", 10000)]
