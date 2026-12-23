"""AUTH-1, AUTH-2 and AUTH-8: every API route refuses a call without a valid sign-in."""

from __future__ import annotations

import json
from collections.abc import Iterator
from datetime import timedelta
from pathlib import Path

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from jwt.algorithms import ECAlgorithm

from app.auth import standin
from app.auth.tokens import BadToken, KeysUnavailable, supabase_checker
from app.config import load_settings
from app.main import create_app
from tests.conftest import BASE_URL, SAM, fastapi_app

PROJECT = "http://project.supabase.invalid"


def api_routes(client: TestClient) -> list[tuple[str, str]]:
    """Every `(method, address)` under /api apart from the test routes, with 1 for each id."""
    paths = fastapi_app(client).openapi()["paths"]
    return [
        (method.upper(), path.replace("{", "").replace("}", ""))
        for path, methods in paths.items()
        for method in methods
        if path.startswith("/api/") and not path.startswith("/api/test/")
    ]


def call(client: TestClient, method: str, path: str, token: str | None):
    address = path
    for name in ("organization_id", "contact_id", "deal_id", "activity_id"):
        address = address.replace(name, "1")
    headers = {} if token is None else {"Authorization": f"Bearer {token}"}
    return client.request(method, address, headers=headers, json={})


def signed_by_someone_else() -> str:
    claims = jwt.decode(standin.issue_token(SAM), options={"verify_signature": False})
    return jwt.encode(claims, ec.generate_private_key(ec.SECP256R1()), algorithm="ES256")


BAD_TOKENS = {
    "no token": lambda: None,
    "not a token": lambda: "nonsense",
    "expired": lambda: standin.issue_token(SAM, lifetime=timedelta(hours=-1)),
    "a wrong signature": signed_by_someone_else,
    "another project": lambda: standin.issue_token(SAM, iss="https://other.supabase.co/auth/v1"),
    "another audience": lambda: standin.issue_token(SAM, aud="anon"),
    "no email": lambda: standin.issue_token(None),
    "an empty email": lambda: standin.issue_token(""),
    "no expiry": lambda: standin.issue_token(SAM, exp=None),
}


@pytest.fixture
def stranger(seeded_client: TestClient) -> Iterator[TestClient]:
    """A client of the seeded app that sends no sign-in of its own."""
    with TestClient(fastapi_app(seeded_client), base_url=BASE_URL) as client:
        yield client


@pytest.mark.parametrize("kind", BAD_TOKENS)
def test_auth1_every_route_refuses_a_call_without_a_valid_sign_in(stranger: TestClient, kind: str):
    routes = api_routes(stranger)
    assert len(routes) >= 29 and ("GET", "/api/me") in routes and ("GET", "/api/meta") in routes
    assert ("GET", "/api/copilot") in routes and ("POST", "/api/copilot/chat") in routes
    for method, path in routes:
        response = call(stranger, method, path, BAD_TOKENS[kind]())
        assert response.status_code == 401, f"{method} {path} with {kind}: {response.status_code}"
        assert response.headers["WWW-Authenticate"] == "Bearer"
        assert response.json() == {"detail": "Sign in first."}


def test_auth1_nothing_changes_when_a_call_is_refused(stranger: TestClient, seeded_client):
    before = seeded_client.get("/api/organizations").json()
    assert stranger.delete("/api/organizations/1").status_code == 401
    assert stranger.post("/api/organizations", json={"name": "Sneaky"}).status_code == 401
    assert seeded_client.get("/api/organizations").json() == before


# --- Signing in to the stand-in, which answers as Supabase Auth does -----------------------------


def sign_in(client: TestClient, grant_type: str, **body):
    return client.post(f"/api/test/auth/v1/token?grant_type={grant_type}", json=body)


def test_auth2_an_email_and_password_give_a_token_that_works(stranger: TestClient):
    response = sign_in(
        stranger, "password", email="Sam.Lee@example.com", password="sam-test-password"
    )
    assert response.status_code == 200
    token = response.json()["access_token"]
    me = stranger.get("/api/me", headers={"Authorization": f"Bearer {token}"})
    assert me.json()["email"] == SAM


@pytest.mark.parametrize(
    ("email", "password"),
    [(SAM, "wrong"), ("nobody@example.com", "sam-test-password"), ("nobody@example.com", "")],
)
def test_auth2_a_wrong_email_or_password_is_refused(stranger: TestClient, email, password):
    response = sign_in(stranger, "password", email=email, password=password)
    assert response.status_code == 400
    assert response.json()["error_code"] == "invalid_credentials"


def test_auth5_a_sign_in_renews_until_it_is_signed_out(stranger: TestClient):
    first = sign_in(stranger, "password", email=SAM, password="sam-test-password").json()
    renewed = sign_in(stranger, "refresh_token", refresh_token=first["refresh_token"]).json()
    # A refresh token works once.
    again = sign_in(stranger, "refresh_token", refresh_token=first["refresh_token"])
    assert again.status_code == 400

    signed_out = stranger.post(
        "/api/test/auth/v1/logout",
        headers={"Authorization": f"Bearer {renewed['access_token']}"},
    )
    assert signed_out.status_code == 204
    after = sign_in(stranger, "refresh_token", refresh_token=renewed["refresh_token"])
    assert after.status_code == 400
    assert stranger.post("/api/test/auth/v1/logout").status_code == 401


def test_auth2_outside_test_mode_there_is_no_stand_in_and_its_tokens_are_refused(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    # Supabase's keys, without the internet: this project publishes one key.
    project_key = ec.generate_private_key(ec.SECP256R1())
    published = {**json.loads(ECAlgorithm.to_jwk(project_key.public_key())), "kid": "one"}
    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", lambda _self: {"keys": [published]})
    settings = load_settings(
        {
            "ACCOUNTABLE_DB": str(tmp_path / "plain.db"),
            "SUPABASE_URL": f"{PROJECT}/",
            "SUPABASE_PUBLISHABLE_KEY": "key",
        }
    )
    claims = jwt.decode(standin.issue_token(SAM), options={"verify_signature": False})
    ours = {**claims, "iss": f"{PROJECT}/auth/v1"}
    real = jwt.encode(ours, project_key, algorithm="ES256", headers={"kid": "one"})

    with TestClient(create_app(settings), base_url=BASE_URL) as client:

        def status(token: str) -> int:
            return client.get("/api/me", headers={"Authorization": f"Bearer {token}"}).status_code

        assert status(real) == 200
        assert status(standin.issue_token(SAM)) == 401
        other_project = jwt.encode(claims, project_key, algorithm="ES256", headers={"kid": "one"})
        assert status(other_project) == 401
        assert client.post("/api/test/auth/v1/token?grant_type=password").status_code == 404


def test_auth1_only_asymmetric_signatures_are_accepted(monkeypatch: pytest.MonkeyPatch):
    # A token "signed" with a shared secret, as the publishable key is known to every browser.
    monkeypatch.setattr(jwt.PyJWKClient, "get_signing_key_from_jwt", lambda *_: jwt.PyJWK(SHARED))
    claims = jwt.decode(standin.issue_token(SAM), options={"verify_signature": False})
    forged = jwt.encode({**claims, "iss": f"{PROJECT}/auth/v1"}, "s" * 32, algorithm="HS256")
    with pytest.raises(BadToken):
        supabase_checker(PROJECT).email(forged)


SHARED = {"kty": "oct", "k": "c3NzcyBzc3NzIHNzc3Mgc3NzcyBzc3NzIHNzc3Mgc3M", "alg": "HS256"}


def test_auth1_when_the_keys_cannot_be_fetched_the_answer_is_not_a_refusal(
    seeded_client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    def offline(*_):
        raise jwt.PyJWKClientConnectionError("offline")

    checker = supabase_checker(PROJECT)
    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", offline)
    with pytest.raises(KeysUnavailable):
        checker.email(standin.issue_token(SAM, sub="x"))

    def unavailable(_token):
        raise KeysUnavailable

    fastapi_app(seeded_client).state.token_checker.email = unavailable
    # 503, so the browser keeps the sign-in and says the server can't be reached.
    assert seeded_client.get("/api/me").status_code == 503
