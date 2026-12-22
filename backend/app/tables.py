"""The four tables, as SQLAlchemy Core (spec 2.2). A change here needs a migration in backend/migrations."""

from __future__ import annotations

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    Table,
    Text,
    false,
)

from app.deals.stages import STAGE_KEYS

metadata = MetaData()

CONTACT_STATUSES = ("lead", "qualified", "customer")
ACTIVITY_KINDS = ("note", "call", "email", "stage_move", "became_customer")


def _in(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


def _who() -> tuple[Column, Column]:
    """The email of who added a row and who last changed it. Empty for the sample data (AUTH-8)."""
    return Column("created_by", Text), Column("updated_by", Text)


organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", Text, nullable=False),
    Column("website", Text),
    Column("industry", Text),
    Column("notes", Text),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    *_who(),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("organization_id", Integer, ForeignKey("organizations.id"), nullable=False),
    Column("name", Text, nullable=False),
    Column("job_title", Text),
    Column("email", Text),
    Column("phone", Text),
    Column("status", Text, nullable=False, server_default="lead"),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    *_who(),
    CheckConstraint(_in("status", CONTACT_STATUSES), name="ck_contacts_status"),
    Index("ix_contacts_organization", "organization_id"),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("organization_id", Integer, ForeignKey("organizations.id"), nullable=False),
    Column("contact_id", Integer, ForeignKey("contacts.id"), nullable=False),
    Column("name", Text, nullable=False),
    Column("stage", Text, nullable=False, server_default="new"),
    Column("value", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date),
    Column("position", Integer, nullable=False, server_default="0"),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    *_who(),
    CheckConstraint(_in("stage", STAGE_KEYS), name="ck_deals_stage"),
    CheckConstraint("probability BETWEEN 0 AND 100", name="ck_deals_probability"),
    CheckConstraint("value >= 0", name="ck_deals_value"),
    Index("ix_deals_stage_position", "stage", "position"),
    Index("ix_deals_organization", "organization_id"),
    Index("ix_deals_contact", "contact_id"),
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("kind", Text, nullable=False),
    Column("contact_id", Integer, ForeignKey("contacts.id")),
    Column("deal_id", Integer, ForeignKey("deals.id")),
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False),
    Column("follow_up_date", Date),
    Column("follow_up_done", Boolean, nullable=False, server_default=false()),
    Column("from_stage", Text),
    Column("to_stage", Text),
    Column("created_at", DateTime, nullable=False),
    *_who(),
    CheckConstraint(_in("kind", ACTIVITY_KINDS), name="ck_activities_kind"),
    CheckConstraint("(contact_id IS NULL) != (deal_id IS NULL)", name="ck_activities_one_parent"),
    CheckConstraint(
        "kind != 'stage_move' OR (deal_id IS NOT NULL AND from_stage IS NOT NULL AND to_stage IS NOT NULL)",
        name="ck_activities_stage_move",
    ),
    CheckConstraint(
        "kind != 'became_customer' OR contact_id IS NOT NULL", name="ck_activities_became_customer"
    ),
    CheckConstraint(
        "NOT follow_up_done OR follow_up_date IS NOT NULL",  # valid on Postgres too
        name="ck_activities_done_needs_follow_up",
    ),
    Index("ix_activities_contact", "contact_id", "occurred_at"),
    Index("ix_activities_deal", "deal_id", "occurred_at"),
    Index("ix_activities_follow_up", "follow_up_date"),
)
