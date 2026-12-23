"""What the browser sends, and the events it gets back. The conversation is in OpenAI's message shape."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.validation import required_text

MAX_MESSAGE_LENGTH = 2000


class Function(BaseModel):
    name: str
    arguments: str


class ToolCall(BaseModel):
    id: str
    type: Literal["function"] = "function"
    function: Function


class UserMessage(BaseModel):
    role: Literal["user"]
    content: str


class AssistantMessage(BaseModel):
    role: Literal["assistant"]
    content: str | None = None
    tool_calls: list[ToolCall] | None = None


class ToolMessage(BaseModel):
    role: Literal["tool"]
    tool_call_id: str
    content: str


# No system message: only the backend writes the instructions.
Message = Annotated[UserMessage | AssistantMessage | ToolMessage, Field(discriminator="role")]


class Decision(BaseModel):
    id: str
    confirm: bool


class ChatRequest(BaseModel):
    messages: list[Message] = []
    message: str | None = None
    decision: Decision | None = None

    @field_validator("message")
    @classmethod
    def _message(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return required_text(
            value, missing="Enter a message.", label="Message", max_length=MAX_MESSAGE_LENGTH
        )

    @model_validator(mode="after")
    def _one_of_the_two(self) -> ChatRequest:
        if (self.message is None) == (self.decision is None):
            raise ValueError("Send a message or a decision.")
        return self

    def history(self) -> list[dict[str, Any]]:
        return [message.model_dump(exclude_none=True) for message in self.messages]


class Status(BaseModel):
    ready: bool
