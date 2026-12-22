"""`npm run seed`: replace all data in the local SQLite file with the sample data (RUN-4).

It never touches Supabase: with `DATABASE_URL` set it says so and changes nothing.
It copies the current database to `<name>.backup.db` first, with SQLite's own backup interface, which is
safe on a live database. In a terminal it asks for a yes. `--yes` skips the question, and so does
running with no terminal. The reload is one transaction, so it works while the app is running.
"""

from __future__ import annotations

import argparse
import sqlite3
import sys
from collections import defaultdict
from collections.abc import Callable
from pathlib import Path

from sqlalchemy import select

from app import tables
from app.config import load_settings
from app.db import make_engine, transaction
from app.migrate import upgrade
from app.seed.generate import reset


def backup_path(db_path: Path) -> Path:
    return db_path.with_name(f"{db_path.stem}.backup{db_path.suffix}")


def back_up(db_path: Path, target: Path) -> None:
    """Copy a database that may be in use. A new backup replaces the older one."""
    target.unlink(missing_ok=True)
    source = sqlite3.connect(db_path)
    try:
        destination = sqlite3.connect(target)
        try:
            source.backup(destination)
        finally:
            destination.close()
    finally:
        source.close()


def main(
    argv: list[str] | None = None,
    *,
    is_terminal: Callable[[], bool] | None = None,
    ask: Callable[[str], str] = input,
    say: Callable[[str], None] = print,
) -> int:
    parser = argparse.ArgumentParser(
        prog="npm run seed --", description="Replace all data with the sample data."
    )
    parser.add_argument("--yes", "-y", action="store_true", help="Skip the question.")
    args = parser.parse_args(argv)

    settings = load_settings()
    if settings.database_url:
        say(
            "DATABASE_URL is set, and npm run seed only works on the local SQLite file. "
            "Nothing was changed."
        )
        return 1
    db_path = settings.db_path
    interactive = sys.stdin.isatty() if is_terminal is None else is_terminal()

    if db_path.exists():
        target = backup_path(db_path)
        if not args.yes and interactive:
            answer = ask(
                f"This replaces all data in {db_path} with the sample data.\n"
                f"The current data is copied to {target} first.\n"
                "Continue? [y/N] "
            )
            if answer.strip().lower() not in ("y", "yes"):
                say("Nothing was changed.")
                return 1
        back_up(db_path, target)
        say(f"Backed up the current data to {target}")

    engine = make_engine(db_path)
    try:
        with transaction(engine, writes=True) as conn:
            upgrade(conn)
            counts = reset(conn, settings.today(), settings.now())
            say(f"Loaded the sample data into {db_path}")
            _print_summary(conn, counts, say)
    finally:
        engine.dispose()
    return 0


def _print_summary(conn, counts: dict[str, int], say: Callable[[str], None]) -> None:
    kinds = defaultdict(int)
    for (kind,) in conn.execute(select(tables.activities.c.kind)):
        kinds[kind] += 1
    people = sum(kinds[k] for k in ("note", "call", "email"))
    say(f"  {counts['organizations']} organizations")
    say(
        f"  {counts['contacts']} contacts: {counts.get('contacts_lead', 0)} leads, "
        f"{counts.get('contacts_qualified', 0)} qualified, {counts.get('contacts_customer', 0)} customers"
    )
    stages = ", ".join(
        f"{counts.get('deals_' + key, 0)} {key}"
        for key in ("new", "qualified", "proposal", "negotiation", "won", "lost")
    )
    say(f"  {counts['deals']} deals: {stages}")
    say(
        f"  {counts['activities']} activities: {people} notes, calls and emails, {counts['activities'] - people} entries made by the app"
    )

    revenue: dict[str, int] = defaultdict(int)
    for close_date, value in conn.execute(
        select(tables.deals.c.close_date, tables.deals.c.value).where(tables.deals.c.stage == "won")
    ):
        revenue[close_date.strftime("%Y-%m")] += value
    say("  Won revenue by month (USD):")
    for month in sorted(revenue):
        say(f"    {month}  {revenue[month]:>9,}")


if __name__ == "__main__":
    raise SystemExit(main())
