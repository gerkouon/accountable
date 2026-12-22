"""Who added and last changed each row, and tables that are closed to Supabase's data API.

Anyone with the publishable key can call that API. With row level security on and no policies it
gives them nothing. The backend connects as the tables' owner, which row level security leaves alone.
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"

TABLES = ("organizations", "contacts", "deals", "activities")


def upgrade() -> None:
    for table in TABLES:
        op.add_column(table, sa.Column("created_by", sa.Text))
        op.add_column(table, sa.Column("updated_by", sa.Text))
    # SQLite has no row level security and no data API, and SQLAlchemy has no word for it.
    if op.get_bind().dialect.name == "postgresql":
        for table in (*TABLES, "alembic_version"):
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
