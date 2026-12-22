"""Alembic's entry point. `app.migrate` hands it an open connection; offline, it writes Postgres SQL."""

from alembic import context

from app.tables import metadata

if context.is_offline_mode():
    context.configure(dialect_name="postgresql")
else:
    context.configure(connection=context.config.attributes["connection"], target_metadata=metadata)

with context.begin_transaction():
    context.run_migrations()
