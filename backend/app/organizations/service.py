"""Organizations: list, read, create, edit and the delete plan (RUL-1).

The delete plan is written once. It works out which contacts, deals and activities go, and both
`delete-impact` (the counts in the dialog) and the delete itself use it.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import Connection, delete, func, insert, select, update

from app.activities import service as activities
from app.deals import service as deal_service
from app.deals.stages import OPEN_STAGE_KEYS
from app.errors import NotFound
from app.tables import contacts, deals, organizations


def _counted():
    contact_counts = (
        select(contacts.c.organization_id, func.count().label("n"))
        .group_by(contacts.c.organization_id)
        .subquery()
    )
    open_deal_counts = (
        select(deals.c.organization_id, func.count().label("n"))
        .where(deals.c.stage.in_(OPEN_STAGE_KEYS))
        .group_by(deals.c.organization_id)
        .subquery()
    )
    return (
        select(
            organizations,
            func.coalesce(contact_counts.c.n, 0).label("contact_count"),
            func.coalesce(open_deal_counts.c.n, 0).label("open_deal_count"),
        )
        .outerjoin(contact_counts, contact_counts.c.organization_id == organizations.c.id)
        .outerjoin(open_deal_counts, open_deal_counts.c.organization_id == organizations.c.id)
    )


def list_organizations(conn: Connection) -> list[dict[str, Any]]:
    rows = conn.execute(_counted().order_by(func.lower(organizations.c.name), organizations.c.id))
    return [dict(row._mapping) for row in rows]


def get_organization(conn: Connection, organization_id: int) -> dict[str, Any]:
    row = conn.execute(_counted().where(organizations.c.id == organization_id)).first()
    if row is None:
        raise NotFound("Organization not found")
    return dict(row._mapping)


def get_detail(conn: Connection, organization_id: int) -> dict[str, Any]:
    result = get_organization(conn, organization_id)
    contact_rows = conn.execute(
        select(
            contacts.c.id,
            contacts.c.name,
            contacts.c.job_title,
            contacts.c.email,
            contacts.c.phone,
            contacts.c.status,
        )
        .where(contacts.c.organization_id == organization_id)
        .order_by(func.lower(contacts.c.name), contacts.c.id)
    )
    deal_rows = conn.execute(
        select(
            deals.c.id,
            deals.c.name,
            deals.c.stage,
            deals.c.value,
            deals.c.probability,
            deals.c.close_date,
            deals.c.contact_id,
            contacts.c.name.label("contact_name"),
        )
        .join(contacts, contacts.c.id == deals.c.contact_id)
        .where(deals.c.organization_id == organization_id)
        .order_by(deals.c.close_date.is_(None), deals.c.close_date, deals.c.id)
    )
    result["contacts"] = [dict(row._mapping) for row in contact_rows]
    result["deals"] = [dict(row._mapping) for row in deal_rows]
    return result


def create_organization(
    conn: Connection, values: dict[str, Any], now: datetime, person: str
) -> dict[str, Any]:
    moment = now.replace(tzinfo=None)
    organization_id = conn.execute(
        insert(organizations)
        .values(
            **values, created_at=moment, updated_at=moment, created_by=person, updated_by=person
        )
        .returning(organizations.c.id)
    ).scalar_one()
    return get_organization(conn, organization_id)


def update_organization(
    conn: Connection, organization_id: int, values: dict[str, Any], now: datetime, person: str
) -> dict[str, Any]:
    get_organization(conn, organization_id)  # 404 if it doesn't exist
    if values:
        conn.execute(
            update(organizations)
            .where(organizations.c.id == organization_id)
            .values(**values, updated_at=now.replace(tzinfo=None), updated_by=person)
        )
    return get_organization(conn, organization_id)


@dataclass(frozen=True)
class DeletePlan:
    """What deleting an organization removes. Counts and delete both read this."""

    organization_id: int
    contact_ids: tuple[int, ...]
    deal_ids: tuple[int, ...]


def plan_delete(conn: Connection, organization_id: int) -> DeletePlan:
    get_organization(conn, organization_id)
    contact_ids = (
        conn.execute(
            select(contacts.c.id)
            .where(contacts.c.organization_id == organization_id)
            .order_by(contacts.c.id)
        )
        .scalars()
        .all()
    )
    deal_ids = (
        conn.execute(
            select(deals.c.id)
            .where(deals.c.organization_id == organization_id)
            .order_by(deals.c.id)
        )
        .scalars()
        .all()
    )
    return DeletePlan(organization_id, tuple(contact_ids), tuple(deal_ids))


def _counts(conn: Connection, plan: DeletePlan) -> dict[str, int]:
    return {
        "contacts": len(plan.contact_ids),
        "deals": len(plan.deal_ids),
        "activities": activities.count_for(
            conn, contact_ids=plan.contact_ids, deal_ids=plan.deal_ids
        ),
    }


def delete_impact(conn: Connection, organization_id: int) -> dict[str, int]:
    return _counts(conn, plan_delete(conn, organization_id))


def delete_organization(conn: Connection, organization_id: int) -> dict[str, int]:
    """Activities first, then deals, then contacts, then the organization (spec 2.4). Returns what went."""
    plan = plan_delete(conn, organization_id)
    removed = _counts(conn, plan)
    activities.delete_for(conn, contact_ids=plan.contact_ids, deal_ids=plan.deal_ids)
    stages = (
        conn.execute(select(deals.c.stage).where(deals.c.id.in_(list(plan.deal_ids))).distinct())
        .scalars()
        .all()
    )
    conn.execute(delete(deals).where(deals.c.id.in_(list(plan.deal_ids))))
    for stage in stages:
        deal_service.renumber(conn, stage)  # the pipeline's columns keep no gaps
    conn.execute(delete(contacts).where(contacts.c.id.in_(list(plan.contact_ids))))
    conn.execute(delete(organizations).where(organizations.c.id == organization_id))
    return removed
