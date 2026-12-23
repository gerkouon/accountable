"""The model on OpenRouter, and its failures in words for the person (CPL-14)."""

from __future__ import annotations

import asyncio
import json
import time
from typing import Any, Protocol

import httpx2

URL = "https://openrouter.ai/api/v1/chat/completions"
TIMEOUT_SECONDS = 60

NO_KEY = "The Copilot isn't set up. It needs an OpenRouter key."
KEY_REFUSED = "OpenRouter refused the key. Check that it is correct."
MINUTE_LIMIT = "Too many requests just now. Wait a minute and try again."
DAILY_LIMIT = "Today's free requests are used up. Try again tomorrow."
NO_MODEL = "No free model is available for this key. Check the privacy settings on OpenRouter."
UNREACHABLE = "The Copilot couldn't reach the model. Try again."

_MESSAGES = {401: KEY_REFUSED, 402: KEY_REFUSED, 403: KEY_REFUSED, 404: NO_MODEL}


class ModelError(Exception):
    """The model gave no reply. The text is ready to show."""


class Model(Protocol):
    async def reply(
        self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]
    ) -> dict[str, Any]:
        """The assistant's message: `content`, `tool_calls` or both."""
        ...


def _is_daily_limit(message: str, headers: httpx2.Headers) -> bool:
    """OpenRouter's docs give no code for this. Its message names the day, or the limit resets far off."""
    if "per-day" in message or "per day" in message:
        return True
    try:
        reset_seconds = int(headers["X-RateLimit-Reset"]) / 1000
    except (KeyError, ValueError):
        return False
    return reset_seconds - time.time() > 120


def _failure(status: int, error: dict[str, Any], headers: httpx2.Headers) -> ModelError:
    if status == 429:
        daily = _is_daily_limit(str(error.get("message", "")).lower(), headers)
        return ModelError(DAILY_LIMIT if daily else MINUTE_LIMIT)
    return ModelError(_MESSAGES.get(status, UNREACHABLE))


def _message_in(response: httpx2.Response) -> dict[str, Any]:
    try:
        body = response.json()
    except json.JSONDecodeError:
        body = {}
    body = body if isinstance(body, dict) else {}
    choices = body.get("choices") or [{}]
    # A failure after the model started comes back as a 200 with the error in the body.
    error = body.get("error") or choices[0].get("error")
    if response.is_error or error:
        error = error if isinstance(error, dict) else {}
        code = error.get("code")
        status = response.status_code if response.is_error or not isinstance(code, int) else code
        raise _failure(status, error, response.headers)
    message = choices[0].get("message") or {}
    if not message.get("content") and not message.get("tool_calls"):
        raise ModelError(UNREACHABLE)
    return message


class OpenRouter:
    def __init__(
        self, key: str, model: str, transport: httpx2.AsyncBaseTransport | None = None
    ) -> None:
        self._key = key
        self._model = model
        self._transport = transport

    async def reply(
        self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]
    ) -> dict[str, Any]:
        try:
            # httpx's timeout is for each read, so a reply that trickles in needs a limit of its own.
            async with asyncio.timeout(TIMEOUT_SECONDS):
                async with httpx2.AsyncClient(
                    transport=self._transport, timeout=TIMEOUT_SECONDS
                ) as client:
                    response = await client.post(
                        URL,
                        headers={"Authorization": f"Bearer {self._key}"},
                        json={"model": self._model, "messages": messages, "tools": tools},
                    )
        except (httpx2.HTTPError, TimeoutError, UnicodeError) as error:
            # A key with a character a header can't carry raises UnicodeError.
            raise ModelError(UNREACHABLE) from error
        return _message_in(response)
