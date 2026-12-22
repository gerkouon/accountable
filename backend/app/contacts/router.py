from __future__ import annotations

from fastapi import APIRouter, Response

from app.auth.person import Person
from app.config import Now
from app.contacts import service
from app.contacts.schemas import (
    ContactCreate,
    ContactDeleteImpact,
    ContactDetail,
    ContactOut,
    ContactUpdate,
)
from app.db import Conn

router = APIRouter(prefix="/api/contacts", tags=["contacts"])


@router.get("", response_model=list[ContactOut])
def list_contacts(conn: Conn):
    return service.list_contacts(conn)


@router.post("", response_model=ContactOut, status_code=201)
def create_contact(body: ContactCreate, conn: Conn, now: Now, person: Person):
    return service.create_contact(conn, body.model_dump(), now, person)


@router.get("/{contact_id}", response_model=ContactDetail)
def get_contact(contact_id: int, conn: Conn):
    return service.get_detail(conn, contact_id)


@router.patch("/{contact_id}", response_model=ContactOut)
def update_contact(contact_id: int, body: ContactUpdate, conn: Conn, now: Now, person: Person):
    values = body.model_dump(include=body.model_fields_set)
    return service.update_contact(conn, contact_id, values, now, person)


@router.delete("/{contact_id}", status_code=204)
def delete_contact(contact_id: int, conn: Conn):
    service.delete_contact(conn, contact_id)
    return Response(status_code=204)


@router.get("/{contact_id}/delete-impact", response_model=ContactDeleteImpact)
def delete_impact(contact_id: int, conn: Conn):
    return service.delete_impact(conn, contact_id)
