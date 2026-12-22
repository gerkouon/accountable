"""Who is calling. Every `/api` route outside the test routes depends on this (AUTH-1, AUTH-8)."""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.auth.tokens import BadToken, KeysUnavailable

_bearer = HTTPBearer(auto_error=False)
_Credentials = Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]


def _refused() -> HTTPException:
    return HTTPException(401, "Sign in first.", headers={"WWW-Authenticate": "Bearer"})


def signed_in_email(request: Request, credentials: _Credentials) -> str:
    if credentials is None:
        raise _refused()
    try:
        return request.app.state.token_checker.email(credentials.credentials)
    except BadToken as error:
        raise _refused() from error
    except KeysUnavailable as error:
        raise HTTPException(503, "Sign-ins can't be checked right now. Try again.") from error


# The email from the token. Never anything the request body or address says.
Person = Annotated[str, Depends(signed_in_email)]
