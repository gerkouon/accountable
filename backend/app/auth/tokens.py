"""Checking a Supabase access token (AUTH-1). Nothing here knows about FastAPI."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

import jwt

ALGORITHMS = ["ES256", "RS256"]  # asymmetric only: nothing the browser holds can sign a token
AUDIENCE = "authenticated"
CLOCK_LEEWAY_SECONDS = 10


class BadToken(Exception):
    """The token doesn't prove who is calling."""


class KeysUnavailable(Exception):
    """Supabase's public keys could not be fetched, so no token can be checked right now."""


class TokenChecker:
    def __init__(self, signing_key: Callable[[str], Any], issuer: str) -> None:
        self._signing_key = signing_key
        self._issuer = issuer

    def email(self, token: str) -> str:
        """The email of the person the token was made for."""
        try:
            claims = jwt.decode(
                token,
                self._signing_key(token),
                algorithms=ALGORITHMS,
                audience=AUDIENCE,
                issuer=self._issuer,
                leeway=CLOCK_LEEWAY_SECONDS,
                options={"require": ["exp", "iss", "aud"]},
            )
        except jwt.PyJWKClientConnectionError as error:
            raise KeysUnavailable from error
        except jwt.PyJWTError as error:
            raise BadToken from error
        email = claims.get("email")
        if not isinstance(email, str) or not email:
            raise BadToken
        return email


def supabase_checker(supabase_url: str) -> TokenChecker:
    """Checks tokens against one Supabase project's published keys."""
    issuer = f"{supabase_url}/auth/v1"
    keys = jwt.PyJWKClient(f"{issuer}/.well-known/jwks.json")
    return TokenChecker(lambda token: keys.get_signing_key_from_jwt(token).key, issuer)
