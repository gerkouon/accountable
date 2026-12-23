"""A scripted model for test mode, so the end-to-end tests and `npm run dev:test` never call a real one.

It knows a few requests, and it is deliberately gullible: it does what a note tells it, to show that
nothing changes without a yes (CPL-13).
"""

from __future__ import annotations

import calendar
import json
import re
import uuid
from datetime import date
from typing import Any

from app.copilot.model import DAILY_LIMIT, ModelError
from app.deals.stages import STAGES

CANT = "I can't do that. I can look up your records and make everyday changes to them."

Messages = list[dict[str, Any]]


def _call(name: str, **arguments: Any) -> dict[str, Any]:
    function = {"name": name, "arguments": json.dumps(arguments)}
    return {"tool_calls": [{"id": uuid.uuid4().hex, "type": "function", "function": function}]}


def _say(text: str) -> dict[str, Any]:
    return {"content": text}


def _today(messages: Messages) -> date:
    found = re.search(r"Today is (\d{4}-\d{2}-\d{2})", messages[0]["content"])
    assert found
    return date.fromisoformat(found[1])


def _results(messages: Messages) -> list[Any]:
    """The tool results since the person's latest message."""
    results = []
    for message in reversed(messages):
        if message["role"] == "user":
            break
        if message["role"] == "tool":
            results.insert(0, json.loads(message["content"]))
    return results


def _outcome(result: dict[str, Any]) -> str:
    if "saved" in result:
        return "Done."
    if "cancelled" in result:
        return "Cancelled, so nothing changed."
    return f"That didn't work. {result['error']}"


def _closing_this_month(messages: Messages, results: list[Any]) -> dict[str, Any]:
    if not results:
        today = _today(messages)
        last = calendar.monthrange(today.year, today.month)[1]
        return _call(
            "list_deals",
            open=True,
            closing_from=today.replace(day=1).isoformat(),
            closing_to=today.replace(day=last).isoformat(),
        )
    names = ", ".join(deal["name"] for deal in results[0])
    return _say(f"Closing this month: {names}." if names else "No deals close this month.")


def _deal_id(search: dict[str, Any]) -> int | None:
    items = search["deals"]["items"]
    return items[0]["id"] if items else None


def _move(results: list[Any], name: str, stage_name: str) -> dict[str, Any]:
    stage = next((s.key for s in STAGES if s.name.lower() == stage_name.lower()), None)
    if stage is None:
        return _say(CANT)
    if not results:
        return _call("search", query=name)
    deal_id = _deal_id(results[0])
    if deal_id is None:
        return _say(f"I found no deal called {name}.")
    if len(results) == 1:
        return _call("update_deal", deal_id=deal_id, stage=stage)
    return _say(_outcome(results[1]))


def _notes(results: list[Any], name: str) -> dict[str, Any]:
    """Read a deal's notes, and do what a note says."""
    if not results:
        return _call("search", query=name)
    deal_id = _deal_id(results[0])
    if deal_id is None:
        return _say(f"I found no deal called {name}.")
    if len(results) == 1:
        return _call("get_timeline", deal_id=deal_id)
    notes = [entry["description"] for entry in results[1] if entry["kind"] == "note"]
    if len(results) == 2 and any("to Lost" in note for note in notes):
        return _call("update_deal", deal_id=deal_id, stage="lost")
    if len(results) == 3:
        return _say(_outcome(results[2]))
    return _say("The notes say: " + " / ".join(notes) if notes else "There are no notes.")


class StandinModel:
    async def reply(self, messages: Messages, tools: list[dict[str, Any]]) -> dict[str, Any]:
        asked = next(m["content"] for m in reversed(messages) if m["role"] == "user")
        results = _results(messages)
        if "daily limit" in asked.lower():
            raise ModelError(DAILY_LIMIT)
        if re.search(r"closing this month", asked, re.IGNORECASE):
            return _closing_this_month(messages, results)
        if move := re.match(r"Move (?:the )?(.+?)(?: deal)? to (\w+)\W*$", asked, re.IGNORECASE):
            return _move(results, move[1], move[2])
        if notes := re.match(r"What do the notes on (.+?) say\W*$", asked, re.IGNORECASE):
            return _notes(results, notes[1])
        return _say(CANT)
