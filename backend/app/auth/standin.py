"""Test mode's Supabase Auth, so tests and `npm run dev:test` need no real password (spec 2.8).

It answers the few calls the browser's sign-in library makes. The people and passwords are made up.
Its key is made at each start, and the app trusts it only in test mode.
"""

from __future__ import annotations

import secrets
import time
import uuid
from datetime import timedelta
from typing import Any

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.auth.tokens import AUDIENCE, TokenChecker

ISSUER = "accountable-stand-in"
PEOPLE = {
    "sam.lee@example.com": "sam-test-password",
    "priya.shah@example.com": "priya-test-password",
}
LIFETIME = timedelta(hours=1)

_key = ec.generate_private_key(ec.SECP256R1())
# Refresh token -> (email, session id). Kept in memory, so a restart ends every test sign-in.
_refresh_tokens: dict[str, tuple[str, str]] = {}

router = APIRouter(prefix="/api/test/auth/v1")


def checker() -> TokenChecker:
    return TokenChecker(lambda _token: _key.public_key(), ISSUER)


def issue_token(email: str | None, *, lifetime: timedelta = LIFETIME, **claims: Any) -> str:
    """An access token as Supabase would make it. Extra claims replace the usual ones."""
    now = int(time.time())
    usual = {
        "iss": ISSUER,
        "aud": AUDIENCE,
        "role": "authenticated",
        "email": email,
        "iat": now,
        "exp": now + int(lifetime.total_seconds()),
    }
    return jwt.encode({**usual, **claims}, _key, algorithm="ES256")


def _session(email: str, session_id: str) -> dict[str, Any]:
    refresh_token = secrets.token_urlsafe(24)
    _refresh_tokens[refresh_token] = (email, session_id)
    seconds = int(LIFETIME.total_seconds())
    return {
        "access_token": issue_token(email, session_id=session_id),
        "token_type": "bearer",
        "expires_in": seconds,
        "expires_at": int(time.time()) + seconds,
        "refresh_token": refresh_token,
        "user": {"id": str(uuid.uuid5(uuid.NAMESPACE_DNS, email)), "email": email},
    }


def _refused(code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=400, content={"error_code": code, "msg": message})


class Credentials(BaseModel):
    email: str = ""
    password: str = ""
    refresh_token: str = ""


@router.post("/token")
def token(grant_type: str, body: Credentials):
    if grant_type == "password":
        email = body.email.strip().lower()
        if PEOPLE.get(email) != body.password:
            return _refused("invalid_credentials", "Invalid login credentials")
        return _session(email, str(uuid.uuid4()))
    known = _refresh_tokens.pop(body.refresh_token, None)
    if grant_type != "refresh_token" or known is None:
        return _refused("refresh_token_not_found", "Invalid Refresh Token")
    return _session(*known)


@router.post("/logout", status_code=204)
def logout(request: Request) -> Response:
    """Ends the one session the access token belongs to."""
    access_token = request.headers.get("Authorization", "").removeprefix("Bearer ")
    try:
        claims = jwt.decode(access_token, _key.public_key(), ["ES256"], audience=AUDIENCE)
    except jwt.PyJWTError:
        return Response(status_code=401)
    for refresh_token, (_, session_id) in list(_refresh_tokens.items()):
        if session_id == claims.get("session_id"):
            del _refresh_tokens[refresh_token]
    return Response(status_code=204)
