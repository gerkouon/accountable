"""CPL-14: what OpenRouter is sent, and each way it can fail. No test calls it."""

from __future__ import annotations

import asyncio
import json
import time

import httpx2
import pytest

from app.copilot import model
from app.copilot.model import ModelError, OpenRouter

KEY = "sk-or-secret"
MESSAGE = {"role": "assistant", "content": "Hello"}


def ask(handler) -> dict:
    client = OpenRouter(KEY, "openrouter/free", httpx2.MockTransport(handler))
    return asyncio.run(client.reply([{"role": "user", "content": "Hi"}], []))


def refusal(handler) -> str:
    with pytest.raises(ModelError) as error:
        ask(handler)
    assert KEY not in str(error.value)
    return str(error.value)


def answering(status: int, body, headers=None):
    return lambda _request: httpx2.Response(status, json=body, headers=headers)


def test_cpl14_the_key_model_messages_and_tools_are_sent():
    seen = []

    def handler(request: httpx2.Request):
        seen.append(request)
        return httpx2.Response(200, json={"choices": [{"message": MESSAGE}]})

    assert ask(handler) == MESSAGE
    assert str(seen[0].url) == model.URL
    assert seen[0].headers["Authorization"] == f"Bearer {KEY}"
    assert json.loads(seen[0].content) == {
        "model": "openrouter/free",
        "messages": [{"role": "user", "content": "Hi"}],
        "tools": [],
    }


def error(code: int, message: str = "No"):
    return {"error": {"code": code, "message": message}}


@pytest.mark.parametrize(
    ("status", "body", "headers", "words"),
    [
        (401, error(401), None, model.KEY_REFUSED),
        (403, error(403), None, model.KEY_REFUSED),
        (404, error(404), None, model.NO_MODEL),
        (429, error(429, "Rate limit exceeded: free-models-per-min"), None, model.MINUTE_LIMIT),
        (429, error(429, "Rate limit exceeded: free-models-per-day"), None, model.DAILY_LIMIT),
        (429, error(429), {"X-RateLimit-Reset": "9999999999999"}, model.DAILY_LIMIT),
        (502, error(502), None, model.UNREACHABLE),
        (500, "not an object", None, model.UNREACHABLE),
        # A failure can arrive inside a 200.
        (200, error(429), None, model.MINUTE_LIMIT),
        (200, {"choices": [{"error": {"code": 502}, "message": MESSAGE}]}, None, model.UNREACHABLE),
        (200, {"choices": [{"message": {"content": None}}]}, None, model.UNREACHABLE),
    ],
)
def test_cpl14_each_failure_has_plain_words(status, body, headers, words):
    assert refusal(answering(status, body, headers)) == words


def test_cpl14_a_limit_that_resets_within_a_minute_is_the_minute_limit():
    soon = {"X-RateLimit-Reset": str(int((time.time() + 30) * 1000))}
    assert refusal(answering(429, error(429), soon)) == model.MINUTE_LIMIT


def test_cpl14_a_reply_that_is_not_json_or_never_comes():
    assert refusal(lambda _r: httpx2.Response(200, text="<html>")) == model.UNREACHABLE

    def timeout(request: httpx2.Request):
        raise httpx2.ReadTimeout("slow", request=request)

    assert refusal(timeout) == model.UNREACHABLE


def test_cpl14_a_reply_that_trickles_is_given_up_on(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(model, "TIMEOUT_SECONDS", 0.01)

    async def slow(_request: httpx2.Request):
        await asyncio.sleep(1)
        return httpx2.Response(200, json={})

    assert refusal(slow) == model.UNREACHABLE
