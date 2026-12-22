"""Activities: log, edit, delete, the two timelines (RUL-5), `delete_for` (every delete uses it) and the system entries
other areas write (RUL-6).

This is the last area in the dependency order, so it reads contacts and deals through `tables.py` and never imports their services.
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import ColumnElement, Connection, delete, func, insert, or_, select, update

from app.activities.schemas import LOGGED_KINDS
from app.errors import FieldInvalid, NotFound, RuleBroken
from app.tables import activities, contacts, deals, organizations
from app.timestamps import to_utc_naive


def _about(contact_ids: Sequence[int], deal_ids: Sequence[int]) -> ColumnElement[bool]:
    """Every activity on these contacts or these deals, system entries included."""
    return or_(
        activities.c.contact_id.in_(list(contact_ids)), activities.c.deal_id.in_(list(deal_ids))
    )


def count_for(
    conn: Connection, *, contact_ids: Sequence[int] = (), deal_ids: Sequence[int] = ()
) -> int:
    """How many activities `delete_for` would remove. It shares `_about`, so the two can't disagree."""
    return conn.execute(
        select(func.count()).select_from(activities).where(_about(contact_ids, deal_ids))
    ).scalar_one()


def delete_for(
    conn: Connection, *, contact_ids: Sequence[int] = (), deal_ids: Sequence[int] = ()
) -> int:
    """Delete every activity on these contacts and deals. Returns how many went."""
    return conn.execute(delete(activities).where(_about(contact_ids, deal_ids))).rowcount


def add_became_customer(
    conn: Connection, contact_id: int, deal_name: str, now: datetime, person: str
) -> None:
    """The system entry on a contact's timeline when a won deal makes them a customer (RUL-6). Read-only afterwards."""
    moment = now.replace(tzinfo=None)
    conn.execute(
        insert(activities).values(
            kind="became_customer",
            contact_id=contact_id,
            description=f"Became a customer when {deal_name} was won",
            occurred_at=moment,
            created_at=moment,
            created_by=person,
            updated_by=person,
        )
    )


def add_stage_move(
    conn: Connection,
    deal_id: int,
    from_stage: str,
    to_stage: str,
    description: str,
    now: datetime,
    person: str,
) -> None:
    """The system entry on a deal's timeline when its stage changes (RUL-6), such as `Moved from Proposal to Negotiation`.

    The caller words the entry, because this area knows no stage names.
    """
    moment = now.replace(tzinfo=None)
    conn.execute(
        insert(activities).values(
            kind="stage_move",
            deal_id=deal_id,
            description=description,
            from_stage=from_stage,
            to_stage=to_stage,
            occurred_at=moment,
            created_at=moment,
            created_by=person,
            updated_by=person,
        )
    )


# --- Reading: one entry, and the two timelines ----------------------------------------------------


def _entries():
    """Every column of an activity, and the name of its deal when it is on one."""
    return select(activities, deals.c.name.label("deal_name")).select_from(
        activities.outerjoin(deals, deals.c.id == activities.c.deal_id)
    )


def _entry(row: Any) -> dict[str, Any]:
    entry = dict(row._mapping)
    entry["editable"] = entry["kind"] in LOGGED_KINDS
    return entry


def get_entry(conn: Connection, activity_id: int) -> dict[str, Any]:
    row = conn.execute(_entries().where(activities.c.id == activity_id)).first()
    if row is None:
        raise NotFound("Activity not found")
    return _entry(row)


def _newest_first(query):
    return query.order_by(activities.c.occurred_at.desc(), activities.c.id.desc())


def contact_timeline(conn: Connection, contact_id: int) -> list[dict[str, Any]]:
    """RUL-5: the entries on the contact, and the entries on every deal where they are the main contact. Newest first."""
    if conn.execute(select(contacts.c.id).where(contacts.c.id == contact_id)).first() is None:
        raise NotFound("Contact not found")
    their_deals = select(deals.c.id).where(deals.c.contact_id == contact_id)
    rows = conn.execute(
        _newest_first(
            _entries().where(
                or_(activities.c.contact_id == contact_id, activities.c.deal_id.in_(their_deals))
            )
        )
    )
    return [_entry(row) for row in rows]


def deal_timeline(conn: Connection, deal_id: int) -> list[dict[str, Any]]:
    if conn.execute(select(deals.c.id).where(deals.c.id == deal_id)).first() is None:
        raise NotFound("Deal not found")
    rows = conn.execute(_newest_first(_entries().where(activities.c.deal_id == deal_id)))
    return [_entry(row) for row in rows]


# --- Reading: the two dashboard lists -----------------------------------------------------------------

FOLLOW_UP_DAYS = 14
RECENT_COUNT = 10


def _about_entries():
    """An activity with what it is about: the deal or the contact it sits on, and that one's organization."""
    organization_id = func.coalesce(deals.c.organization_id, contacts.c.organization_id)
    return select(
        activities.c.id,
        activities.c.kind,
        activities.c.description,
        activities.c.occurred_at,
        activities.c.created_at,
        activities.c.created_by,
        activities.c.follow_up_date,
        activities.c.contact_id,
        activities.c.deal_id,
        func.coalesce(deals.c.name, contacts.c.name).label("subject"),
        organizations.c.name.label("organization"),
    ).select_from(
        activities.outerjoin(deals, deals.c.id == activities.c.deal_id)
        .outerjoin(contacts, contacts.c.id == activities.c.contact_id)
        .join(organizations, organizations.c.id == organization_id)
    )


def follow_ups(conn: Connection, today: date) -> list[dict[str, Any]]:
    """DSH-6: follow-ups not done that are overdue, then those due in the next 14 days. Day 14 is in, day 15 is out.

    One order does both: the oldest date first puts overdue ones first, and the later ones follow soonest first.
    """
    query = (
        _about_entries()
        .where(
            activities.c.follow_up_date.is_not(None),
            activities.c.follow_up_done.is_(False),
            activities.c.follow_up_date <= today + timedelta(days=FOLLOW_UP_DAYS),
        )
        .order_by(activities.c.follow_up_date, activities.c.id)
    )
    return [dict(row._mapping) for row in conn.execute(query)]


def count_overdue(conn: Connection, today: date) -> int:
    """How many follow-ups not done are due before today (DSH-2). The list above shows these too, all of them."""
    query = (
        select(func.count())
        .select_from(activities)
        .where(activities.c.follow_up_date < today, activities.c.follow_up_done.is_(False))
    )
    return conn.execute(query).scalar_one()


def recent(conn: Connection) -> list[dict[str, Any]]:
    """DSH-7: the latest entries of any kind, the ones the app wrote included. Newest first."""
    return [
        dict(row._mapping)
        for row in conn.execute(_newest_first(_about_entries()).limit(RECENT_COUNT))
    ]


# --- Writing: log, edit, delete ---------------------------------------------------------------------


def _not_in_the_future(when: datetime, now: datetime) -> datetime:
    """Spec 1.2: "when" can't be in the future. Times are compared as UTC."""
    moment = to_utc_naive(when)
    if moment > to_utc_naive(now):
        raise FieldInvalid("occurred_at", "Choose a time that isn't in the future.")
    return moment


def log_activity(
    conn: Connection,
    *,
    contact_id: int | None = None,
    deal_id: int | None = None,
    values: dict[str, Any],
    now: datetime,
    person: str,
) -> dict[str, Any]:
    """Log a note, call or email on one contact or one deal, and on nothing else (spec 1.2: "about")."""
    if (contact_id is None) == (deal_id is None):
        raise ValueError("An activity is about one contact or one deal")
    if (
        contact_id is not None
        and conn.execute(select(contacts.c.id).where(contacts.c.id == contact_id)).first() is None
    ):
        raise NotFound("Contact not found")
    if (
        deal_id is not None
        and conn.execute(select(deals.c.id).where(deals.c.id == deal_id)).first() is None
    ):
        raise NotFound("Deal not found")

    when = values.get("occurred_at")
    follow_up_date: date | None = values.get("follow_up_date")
    activity_id = conn.execute(
        insert(activities)
        .values(
            kind=values["kind"],
            contact_id=contact_id,
            deal_id=deal_id,
            description=values["description"],
            occurred_at=_not_in_the_future(when, now) if when is not None else to_utc_naive(now),
            follow_up_date=follow_up_date,
            follow_up_done=False,
            created_at=to_utc_naive(now),
            created_by=person,
            updated_by=person,
        )
        .returning(activities.c.id)
    ).scalar_one()
    return get_entry(conn, activity_id)


def _only_logged(entry: dict[str, Any]) -> None:
    """RUL-4: the entries the app wrote can't be changed or deleted by hand."""
    if not entry["editable"]:
        raise RuleBroken("Entries the app wrote can't be edited or deleted.")


def update_activity(
    conn: Connection, activity_id: int, values: dict[str, Any], now: datetime, person: str
) -> dict[str, Any]:
    """Save what was sent. Clearing the follow-up date clears done, and done needs a follow-up date (spec 1.2)."""
    current = get_entry(conn, activity_id)
    _only_logged(current)
    changes: dict[str, Any] = {key: values[key] for key in ("kind", "description") if key in values}
    if "occurred_at" in values:
        changes["occurred_at"] = _not_in_the_future(values["occurred_at"], now)

    follow_up_date = (
        values["follow_up_date"] if "follow_up_date" in values else current["follow_up_date"]
    )
    done = values["follow_up_done"] if "follow_up_done" in values else current["follow_up_done"]
    if follow_up_date is None:
        if values.get("follow_up_done"):
            raise FieldInvalid("follow_up_done", "Add a follow-up date before marking it done.")
        done = False
    if "follow_up_date" in values or "follow_up_done" in values:
        changes.update(follow_up_date=follow_up_date, follow_up_done=done)

    if changes:
        conn.execute(
            update(activities)
            .where(activities.c.id == activity_id)
            .values(**changes, updated_by=person)
        )
    return get_entry(conn, activity_id)


def delete_activity(conn: Connection, activity_id: int) -> None:
    """RUL-4: removes only this activity."""
    _only_logged(get_entry(conn, activity_id))
    conn.execute(delete(activities).where(activities.c.id == activity_id))
