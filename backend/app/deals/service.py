"""Deals: list, read, create, edit, move, delete, and `change_stage`, the one place a stage is written (RUL-6).

`change_stage` is used by create, by edit and by `move_deal`, so a stage change gives the same result from
every screen. Positions (call 6) are kept as 0, 1, 2 ... in each stage's column, with no gaps.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from sqlalchemy import Connection, delete, func, insert, select, update

from app.activities import service as activities
from app.contacts import service as contacts_service
from app.deals.stages import CLOSED_STAGE_KEYS, stage_name, usual_probability
from app.errors import FieldInvalid, NotFound
from app.tables import contacts, deals, organizations


def _joined():
    return (
        select(
            deals,
            organizations.c.name.label("organization_name"),
            contacts.c.name.label("contact_name"),
        )
        .join(organizations, organizations.c.id == deals.c.organization_id)
        .join(contacts, contacts.c.id == deals.c.contact_id)
    )


def list_deals(conn: Connection) -> list[dict[str, Any]]:
    rows = conn.execute(
        _joined().order_by(
            deals.c.close_date.is_(None), deals.c.close_date, func.lower(deals.c.name), deals.c.id
        )
    )
    return [dict(row._mapping) for row in rows]


def get_deal(conn: Connection, deal_id: int) -> dict[str, Any]:
    row = conn.execute(_joined().where(deals.c.id == deal_id)).first()
    if row is None:
        raise NotFound("Deal not found")
    return dict(row._mapping)


# --- Positions -----------------------------------------------------------------------------------


def _column(conn: Connection, stage: str, *, without: int | None = None) -> list[int]:
    query = select(deals.c.id).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id)
    if without is not None:
        query = query.where(deals.c.id != without)
    return list(conn.execute(query).scalars())


def _write_order(conn: Connection, ids: list[int]) -> None:
    """Number the deals 0, 1, 2 ... in the order given. Rows that already have their number are left alone."""
    current = (
        dict(conn.execute(select(deals.c.id, deals.c.position).where(deals.c.id.in_(ids))).all())
        if ids
        else {}
    )
    for position, deal_id in enumerate(ids):
        if current.get(deal_id) != position:
            conn.execute(update(deals).where(deals.c.id == deal_id).values(position=position))


def _place(conn: Connection, stage: str, deal_id: int, index: int) -> None:
    """Put the deal at `index` in its column, clamped to the ends, and number the whole column again."""
    ids = _column(conn, stage, without=deal_id)
    ids.insert(max(0, min(index, len(ids))), deal_id)
    _write_order(conn, ids)


def renumber(conn: Connection, stage: str) -> None:
    """Close the gap a card leaves behind. Deleting an organization uses it too."""
    _write_order(conn, _column(conn, stage))


# --- The stage rule (RUL-6) ----------------------------------------------------------------------


@dataclass(frozen=True)
class StageChange:
    """What `change_stage` did on its own, for the toast on the pipeline (PIP-8)."""

    close_date_set: bool
    became_customer: bool


def change_stage(
    conn: Connection,
    deal_id: int,
    new_stage: str,
    *,
    probability: int | None,
    close_date: date | None,
    now: datetime,
    today: date,
    person: str,
    record_move: bool = True,
) -> StageChange:
    """The only code that writes a deal's stage. `probability` and `close_date` are the values sent with the change, if any.

    - The probability becomes the new stage's usual one, unless a value was sent.
    - At Won or Lost, the close date becomes today, unless a date was sent (call 5: it is never blank there).
    - At Won, the main contact becomes a customer if they aren't yet.
    - A `Moved from X to Y` entry goes on the deal, unless `record_move` is off.
    None of it is undone when a deal leaves Won (RUL-7).
    """
    deal = get_deal(conn, deal_id)
    old_stage = deal["stage"]
    if old_stage == new_stage:
        return StageChange(close_date_set=False, became_customer=False)

    values: dict[str, Any] = {
        "stage": new_stage,
        "probability": usual_probability(new_stage) if probability is None else probability,
        "updated_at": now.replace(tzinfo=None),
        "updated_by": person,
    }
    close_date_set = False
    if close_date is not None:
        values["close_date"] = close_date
    elif new_stage in CLOSED_STAGE_KEYS:
        values["close_date"] = today
        close_date_set = True
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))

    if record_move:
        activities.add_stage_move(
            conn,
            deal_id,
            old_stage,
            new_stage,
            f"Moved from {stage_name(old_stage)} to {stage_name(new_stage)}",
            now,
            person,
        )
    became_customer = new_stage == "won" and contacts_service.make_customer(
        conn, deal["contact_id"], deal["name"], now, person
    )
    return StageChange(close_date_set=close_date_set, became_customer=became_customer)


# --- Create, edit, delete ------------------------------------------------------------------------


def _check_contact(
    conn: Connection, organization_id: int, contact_id: int, *, message: str
) -> None:
    """The organization exists, and the main contact works there (RUL-9)."""
    if (
        conn.execute(
            select(organizations.c.id).where(organizations.c.id == organization_id)
        ).first()
        is None
    ):
        raise FieldInvalid("organization_id", "Choose an organization.")
    row = conn.execute(
        select(contacts.c.organization_id).where(contacts.c.id == contact_id)
    ).first()
    if row is None or row.organization_id != organization_id:
        raise FieldInvalid("contact_id", message)


def create_deal(
    conn: Connection, values: dict[str, Any], now: datetime, today: date, person: str
) -> dict[str, Any]:
    """A new deal starts at New, the table's default, and goes to its stage through `change_stage`.

    So a deal created at Won follows the same rules as a move (spec 1.1, concern 3): usual probability, a close date of
    today if blank, and its contact made a customer. Only a deal created at Won or Lost gets a `Moved from New to ...` entry.
    """
    _check_contact(
        conn,
        values["organization_id"],
        values["contact_id"],
        message="Choose a contact who works at this organization.",
    )
    values = dict(values)
    stage = values.pop("stage")
    probability = values.pop("probability", None)
    close_date = values.pop("close_date", None)
    moment = now.replace(tzinfo=None)

    deal_id = conn.execute(
        insert(deals)
        .values(
            **values,
            probability=usual_probability("new"),
            position=0,
            created_at=moment,
            updated_at=moment,
            created_by=person,
            updated_by=person,
        )
        .returning(deals.c.id)
    ).scalar_one()

    if stage == "new":
        sent = {
            key: value
            for key, value in (("probability", probability), ("close_date", close_date))
            if value is not None
        }
        if sent:
            conn.execute(update(deals).where(deals.c.id == deal_id).values(**sent))
    else:
        change_stage(
            conn,
            deal_id,
            stage,
            probability=probability,
            close_date=close_date,
            now=now,
            today=today,
            person=person,
            record_move=stage in CLOSED_STAGE_KEYS,
        )
    _place(conn, stage, deal_id, 0)
    return get_deal(conn, deal_id)


def update_deal(
    conn: Connection,
    deal_id: int,
    values: dict[str, Any],
    now: datetime,
    today: date,
    person: str,
) -> dict[str, Any]:
    """Save what was sent. A stage change goes through `change_stage`, and the deal lands at the top of its new column (call 6)."""
    values = dict(values)
    current = get_deal(conn, deal_id)

    organization_id = values.get("organization_id", current["organization_id"])
    contact_id = values.get("contact_id", current["contact_id"])
    if organization_id != current["organization_id"] and "contact_id" not in values:
        raise FieldInvalid("contact_id", "Choose a main contact from the new organization.")
    if "organization_id" in values or "contact_id" in values:
        message = (
            "Choose a main contact from the new organization."
            if organization_id != current["organization_id"]
            else "Choose a contact who works at this organization."
        )
        _check_contact(conn, organization_id, contact_id, message=message)

    new_stage = values.pop("stage", None)
    changing_stage = new_stage is not None and new_stage != current["stage"]
    probability_sent = "probability" in values
    close_date_sent = "close_date" in values

    plain = {
        key: values[key]
        for key in ("name", "organization_id", "contact_id", "value")
        if key in values
    }
    if not changing_stage:
        if probability_sent:
            plain["probability"] = values["probability"]
        if close_date_sent:
            # Call 5: a deal at Won or Lost is never left without a close date, on edit too.
            blank_at_closed = values["close_date"] is None and current["stage"] in CLOSED_STAGE_KEYS
            plain["close_date"] = today if blank_at_closed else values["close_date"]
    if plain:
        conn.execute(
            update(deals)
            .where(deals.c.id == deal_id)
            .values(**plain, updated_at=now.replace(tzinfo=None), updated_by=person)
        )

    if changing_stage:
        change_stage(
            conn,
            deal_id,
            new_stage,
            probability=values.get("probability"),
            close_date=values.get("close_date"),
            now=now,
            today=today,
            person=person,
        )
        if close_date_sent and values["close_date"] is None and new_stage not in CLOSED_STAGE_KEYS:
            conn.execute(update(deals).where(deals.c.id == deal_id).values(close_date=None))
        renumber(conn, current["stage"])
        _place(conn, new_stage, deal_id, 0)
    return get_deal(conn, deal_id)


def delete_impact(conn: Connection, deal_id: int) -> dict[str, int]:
    get_deal(conn, deal_id)
    return {"activities": activities.count_for(conn, deal_ids=[deal_id])}


def delete_deal(conn: Connection, deal_id: int) -> None:
    """RUL-2: the deal's activities and stage moves go with it."""
    deal = get_deal(conn, deal_id)
    activities.delete_for(conn, deal_ids=[deal_id])
    conn.execute(delete(deals).where(deals.c.id == deal_id))
    renumber(conn, deal["stage"])


# --- Move (the pipeline) -------------------------------------------------------------------------


def move_deal(
    conn: Connection,
    deal_id: int,
    stage: str,
    index: int,
    now: datetime,
    today: date,
    person: str,
) -> dict[str, Any]:
    """Drop a card at `index` in a column. Dragging to another stage applies RUL-6 with the usual probability.

    Within one column only the order changes: no entry, and a probability set by hand is left alone.
    """
    deal = get_deal(conn, deal_id)
    old_stage = deal["stage"]
    change = StageChange(close_date_set=False, became_customer=False)
    if stage != old_stage:
        change = change_stage(
            conn,
            deal_id,
            stage,
            probability=None,
            close_date=None,
            now=now,
            today=today,
            person=person,
        )
        renumber(conn, old_stage)
    _place(conn, stage, deal_id, index)
    return {
        "deal": get_deal(conn, deal_id),
        "stage_changed": stage != old_stage,
        "close_date_set": change.close_date_set,
        "became_customer": change.became_customer,
        "contact_name": deal["contact_name"],
    }
