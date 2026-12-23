"""A model that says what each test scripts, and helpers to talk to the Copilot."""

from __future__ import annotations

import json
import uuid
from collections.abc import Callable
from typing import Any

from fastapi.testclient import TestClient

from tests.conftest import fastapi_app

Script = Callable[[list[dict[str, Any]]], dict[str, Any]]
Reply = dict[str, Any] | Exception | Script


def call(tool: str, /, **arguments: Any) -> dict[str, Any]:
    function = {"name": tool, "arguments": json.dumps(arguments)}
    return {"id": uuid.uuid4().hex, "type": "function", "function": function}


def asks(*calls: dict[str, Any]) -> dict[str, Any]:
    return {"tool_calls": list(calls)}


def says(text: str) -> dict[str, Any]:
    return {"content": text}


class FakeModel:
    def __init__(self, *replies: Reply) -> None:
        self.replies = list(replies)
        self.seen: list[list[dict[str, Any]]] = []
        self.tools: list[dict[str, Any]] = []

    async def reply(
        self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]
    ) -> dict[str, Any]:
        self.seen.append(list(messages))
        self.tools = tools
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        if isinstance(reply, dict):
            return reply
        return reply(messages)


class Chat:
    """The browser's side: it keeps the conversation and sends it back."""

    def __init__(self, client: TestClient, *replies: Reply) -> None:
        self.client = client
        self.model = FakeModel(*replies)
        fastapi_app(client).state.copilot_model = self.model
        self.messages: list[dict[str, Any]] = []

    def _send(self, **body: Any) -> list[dict[str, Any]]:
        response = self.client.post("/api/copilot/chat", json={"messages": self.messages, **body})
        assert response.status_code == 200, response.text
        events = [json.loads(line) for line in response.text.splitlines()]
        assert events[-1]["type"] == "messages"
        self.messages = events[-1]["messages"]
        return [event for event in events if event["type"] != "messages"]

    def say(self, message: str) -> list[dict[str, Any]]:
        return self._send(message=message)

    def decide(self, proposal: dict[str, Any], *, confirm: bool = True) -> list[dict[str, Any]]:
        return self._send(decision={"id": proposal["id"], "confirm": confirm})

    def results(self) -> list[Any]:
        return [json.loads(m["content"]) for m in self.messages if m["role"] == "tool"]


def of(events: list[dict[str, Any]], kind: str) -> dict[str, Any]:
    """The one event of this kind."""
    found = [event for event in events if event["type"] == kind]
    assert len(found) == 1, events
    return found[0]


def add(client: TestClient, path: str, **body: Any) -> dict[str, Any]:
    response = client.post(f"/api{path}", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def records(client: TestClient) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    """One organization, its contact Sam Ray, and a deal at Proposal."""
    organization = add(client, "/organizations", name="Acme")
    contact = add(client, "/contacts", name="Sam Ray", organization_id=organization["id"])
    deal = add(
        client,
        "/deals",
        name="Fleet tracking",
        organization_id=organization["id"],
        contact_id=contact["id"],
        stage="proposal",
        value=12000,
        close_date="2026-06-20",
    )
    return organization, contact, deal


def everything(client: TestClient) -> list[Any]:
    """All that a change could touch."""
    paths = ["/organizations", "/contacts", "/deals"]
    found = [client.get(f"/api{path}").json() for path in paths]
    for deal in found[2]:
        found.append(client.get(f"/api/deals/{deal['id']}/timeline").json())
    for contact in found[1]:
        found.append(client.get(f"/api/contacts/{contact['id']}/timeline").json())
    return found
