"""The Copilot's two routes. Neither opens a database connection, so a tool call never waits on its own request."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from app.auth.names import display_name
from app.auth.person import Person
from app.config import Today
from app.copilot import cards
from app.copilot.loop import Conversation
from app.copilot.model import NO_KEY
from app.copilot.schemas import ChatRequest, Status
from app.copilot.tools import Api

router = APIRouter(prefix="/api/copilot", tags=["copilot"])


@router.get("", response_model=Status)
async def status(request: Request):
    return Status(ready=request.app.state.copilot_model is not None)


@router.post("/chat")
async def chat(body: ChatRequest, request: Request, today: Today, person: Person):
    model = request.app.state.copilot_model
    if model is None:
        raise HTTPException(503, NO_KEY)

    async def events() -> AsyncIterator[str]:
        api = Api(request.app, request.headers["Authorization"])
        try:
            context = cards.Context(api, today, request.app.state.settings.time_zone)
            conversation = Conversation(model, context, display_name(person), body.history())
            if body.decision:
                stream = conversation.decide(body.decision)
            else:
                assert body.message is not None
                stream = conversation.say(body.message)
            async for event in stream:
                yield json.dumps(event) + "\n"
        finally:
            await api.close()

    return StreamingResponse(events(), media_type="application/x-ndjson")
