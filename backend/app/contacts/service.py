"""Contacts: list, read, create, edit, delete, and `make_customer`.

Two rules live here. A contact can't change organization while they are the main contact of a deal
(RUL-9), and can't be deleted while they are (RUL-3). Both go through `blocking_deals`.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import Connection, delete, func, insert, select, update

from app.activities import service as activities
from app.errors import FieldInvalid, NotFound, RuleBroken
from app.formatting import plural
from app.tables import contacts, deals, organizations


def _with_organization():
    return select(contacts, organizations.c.name.label("organization_name")).join(
        organizations, organizations.c.id == contacts.c.organization_id
    )


def list_contacts(conn: Connection) -> list[dict[str, Any]]:
    rows = conn.execute(_with_organization().order_by(func.lower(contacts.c.name), contacts.c.id))
    return [dict(row._mapping) for row in rows]


def get_contact(conn: Connection, contact_id: int) -> dict[str, Any]:
    row = conn.execute(_with_organization().where(contacts.c.id == contact_id)).first()
    if row is None:
        raise NotFound("Contact not found")
    return dict(row._mapping)


def get_detail(conn: Connection, contact_id: int) -> dict[str, Any]:
    """The contact with the deals where they are the main contact, soonest close date first."""
    result = get_contact(conn, contact_id)
    rows = conn.execute(
        select(
            deals.c.id,
            deals.c.name,
            deals.c.stage,
            deals.c.value,
            deals.c.probability,
            deals.c.close_date,
        )
        .where(deals.c.contact_id == contact_id)
        .order_by(deals.c.close_date.is_(None), deals.c.close_date, deals.c.id)
    )
    result["deals"] = [dict(row._mapping) for row in rows]
    return result


def _require_organization(conn: Connection, organization_id: int) -> None:
    exists = conn.execute(
        select(organizations.c.id).where(organizations.c.id == organization_id)
    ).first()
    if exists is None:
        raise FieldInvalid("organization_id", "Choose an organization.")


def create_contact(
    conn: Connection, values: dict[str, Any], now: datetime, person: str
) -> dict[str, Any]:
    _require_organization(conn, values["organization_id"])
    moment = now.replace(tzinfo=None)
    contact_id = conn.execute(
        insert(contacts)
        .values(
            **values, created_at=moment, updated_at=moment, created_by=person, updated_by=person
        )
        .returning(contacts.c.id)
    ).scalar_one()
    return get_contact(conn, contact_id)


def blocking_deals(conn: Connection, contact_id: int) -> list[dict[str, Any]]:
    """The deals where this contact is the main contact, by name."""
    rows = conn.execute(
        select(deals.c.id, deals.c.name)
        .where(deals.c.contact_id == contact_id)
        .order_by(func.lower(deals.c.name), deals.c.id)
    )
    return [dict(row._mapping) for row in rows]


def update_contact(
    conn: Connection, contact_id: int, values: dict[str, Any], now: datetime, person: str
) -> dict[str, Any]:
    current = get_contact(conn, contact_id)
    new_organization = values.get("organization_id", current["organization_id"])
    if new_organization != current["organization_id"]:
        _require_organization(conn, new_organization)
        blocking = blocking_deals(conn, contact_id)
        if blocking:
            raise RuleBroken(
                f"{current['name']} is the main contact on {plural(len(blocking), 'deal')}. "
                f"Change the main contact on {'that deal' if len(blocking) == 1 else 'those deals'} first.",
                deals=blocking,
            )
    if values:
        conn.execute(
            update(contacts)
            .where(contacts.c.id == contact_id)
            .values(**values, updated_at=now.replace(tzinfo=None), updated_by=person)
        )
    return get_contact(conn, contact_id)


def delete_impact(conn: Connection, contact_id: int) -> dict[str, Any]:
    get_contact(conn, contact_id)
    return {
        "activities": activities.count_for(conn, contact_ids=[contact_id]),
        "blocking_deals": blocking_deals(conn, contact_id),
    }


def delete_contact(conn: Connection, contact_id: int) -> None:
    """RUL-3: the contact's activities and system entries go with them, unless they are a main contact."""
    contact = get_contact(conn, contact_id)
    blocking = blocking_deals(conn, contact_id)
    if blocking:
        names = ", ".join(deal["name"] for deal in blocking)
        raise RuleBroken(
            f"{contact['name']} is the main contact on {plural(len(blocking), 'deal')}: {names}. "
            f"Change the main contact on {'that deal' if len(blocking) == 1 else 'those deals'} first.",
            deals=blocking,
        )
    activities.delete_for(conn, contact_ids=[contact_id])
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))


def make_customer(
    conn: Connection, contact_id: int, deal_name: str, now: datetime, person: str
) -> bool:
    """RUL-6: a won deal makes its main contact a customer, once. Returns True when it changed anything.

    A contact who is already a customer is left alone, and gets no second entry.
    """
    status = conn.execute(select(contacts.c.status).where(contacts.c.id == contact_id)).scalar_one()
    if status == "customer":
        return False
    conn.execute(
        update(contacts)
        .where(contacts.c.id == contact_id)
        .values(status="customer", updated_at=now.replace(tzinfo=None), updated_by=person)
    )
    activities.add_became_customer(conn, contact_id, deal_name, now, person)
    return True
