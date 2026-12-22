from __future__ import annotations

from fastapi import APIRouter, Response

from app.activities import service
from app.activities.schemas import ActivityCreate, ActivityUpdate, EntryOut
from app.auth.person import Person
from app.config import Now
from app.db import Conn

# Timelines and logging live under the contact or deal they belong to, edits under /api/activities.
router = APIRouter(tags=["activities"])


@router.get("/api/contacts/{contact_id}/timeline", response_model=list[EntryOut])
def contact_timeline(contact_id: int, conn: Conn):
    return service.contact_timeline(conn, contact_id)


@router.get("/api/deals/{deal_id}/timeline", response_model=list[EntryOut])
def deal_timeline(deal_id: int, conn: Conn):
    return service.deal_timeline(conn, deal_id)


@router.post("/api/contacts/{contact_id}/activities", response_model=EntryOut, status_code=201)
def log_on_contact(contact_id: int, body: ActivityCreate, conn: Conn, now: Now, person: Person):
    return service.log_activity(
        conn, contact_id=contact_id, values=body.model_dump(), now=now, person=person
    )


@router.post("/api/deals/{deal_id}/activities", response_model=EntryOut, status_code=201)
def log_on_deal(deal_id: int, body: ActivityCreate, conn: Conn, now: Now, person: Person):
    return service.log_activity(
        conn, deal_id=deal_id, values=body.model_dump(), now=now, person=person
    )


@router.patch("/api/activities/{activity_id}", response_model=EntryOut)
def update_activity(activity_id: int, body: ActivityUpdate, conn: Conn, now: Now, person: Person):
    values = body.model_dump(include=body.model_fields_set)
    return service.update_activity(conn, activity_id, values, now, person)


@router.delete("/api/activities/{activity_id}", status_code=204)
def delete_activity(activity_id: int, conn: Conn):
    service.delete_activity(conn, activity_id)
    return Response(status_code=204)
