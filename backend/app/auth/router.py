from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel

from app.auth.names import display_name, initials
from app.auth.person import Person

router = APIRouter(prefix="/api", tags=["people"])


class MeOut(BaseModel):
    email: str
    name: str
    initials: str


@router.get("/me", response_model=MeOut)
def me(person: Person) -> MeOut:
    return MeOut(email=person, name=display_name(person), initials=initials(person))
