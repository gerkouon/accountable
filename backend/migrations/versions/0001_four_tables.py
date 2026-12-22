"""The four tables as they were before sign-in.

A migration is a record of what was done, so it names its own values and never reads `app.tables`.
A local database made before there were migrations is marked as this one, not run through it.
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None


def _id() -> sa.Column:
    return sa.Column("id", sa.Integer, primary_key=True)


def _stamp(name: str) -> sa.Column:
    return sa.Column(name, sa.DateTime, nullable=False)


def upgrade() -> None:
    op.create_table(
        "organizations",
        _id(),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("website", sa.Text),
        sa.Column("industry", sa.Text),
        sa.Column("notes", sa.Text),
        _stamp("created_at"),
        _stamp("updated_at"),
    )
    op.create_table(
        "contacts",
        _id(),
        sa.Column("organization_id", sa.Integer, sa.ForeignKey("organizations.id"), nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("job_title", sa.Text),
        sa.Column("email", sa.Text),
        sa.Column("phone", sa.Text),
        sa.Column("status", sa.Text, nullable=False, server_default="lead"),
        _stamp("created_at"),
        _stamp("updated_at"),
        sa.CheckConstraint(
            "status IN ('lead', 'qualified', 'customer')", name="ck_contacts_status"
        ),
    )
    op.create_index("ix_contacts_organization", "contacts", ["organization_id"])
    op.create_table(
        "deals",
        _id(),
        sa.Column("organization_id", sa.Integer, sa.ForeignKey("organizations.id"), nullable=False),
        sa.Column("contact_id", sa.Integer, sa.ForeignKey("contacts.id"), nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("stage", sa.Text, nullable=False, server_default="new"),
        sa.Column("value", sa.Integer, nullable=False),
        sa.Column("probability", sa.Integer, nullable=False),
        sa.Column("close_date", sa.Date),
        sa.Column("position", sa.Integer, nullable=False, server_default="0"),
        _stamp("created_at"),
        _stamp("updated_at"),
        sa.CheckConstraint(
            "stage IN ('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')",
            name="ck_deals_stage",
        ),
        sa.CheckConstraint("probability BETWEEN 0 AND 100", name="ck_deals_probability"),
        sa.CheckConstraint("value >= 0", name="ck_deals_value"),
    )
    op.create_index("ix_deals_stage_position", "deals", ["stage", "position"])
    op.create_index("ix_deals_organization", "deals", ["organization_id"])
    op.create_index("ix_deals_contact", "deals", ["contact_id"])
    op.create_table(
        "activities",
        _id(),
        sa.Column("kind", sa.Text, nullable=False),
        sa.Column("contact_id", sa.Integer, sa.ForeignKey("contacts.id")),
        sa.Column("deal_id", sa.Integer, sa.ForeignKey("deals.id")),
        sa.Column("description", sa.Text, nullable=False),
        _stamp("occurred_at"),
        sa.Column("follow_up_date", sa.Date),
        sa.Column("follow_up_done", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("from_stage", sa.Text),
        sa.Column("to_stage", sa.Text),
        _stamp("created_at"),
        sa.CheckConstraint(
            "kind IN ('note', 'call', 'email', 'stage_move', 'became_customer')",
            name="ck_activities_kind",
        ),
        sa.CheckConstraint(
            "(contact_id IS NULL) != (deal_id IS NULL)", name="ck_activities_one_parent"
        ),
        sa.CheckConstraint(
            "kind != 'stage_move' OR "
            "(deal_id IS NOT NULL AND from_stage IS NOT NULL AND to_stage IS NOT NULL)",
            name="ck_activities_stage_move",
        ),
        sa.CheckConstraint(
            "kind != 'became_customer' OR contact_id IS NOT NULL",
            name="ck_activities_became_customer",
        ),
        sa.CheckConstraint(
            "NOT follow_up_done OR follow_up_date IS NOT NULL",
            name="ck_activities_done_needs_follow_up",
        ),
    )
    op.create_index("ix_activities_contact", "activities", ["contact_id", "occurred_at"])
    op.create_index("ix_activities_deal", "activities", ["deal_id", "occurred_at"])
    op.create_index("ix_activities_follow_up", "activities", ["follow_up_date"])
