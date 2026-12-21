"""Settings, read from the environment when `create_app()` runs (plan, calls 2 to 4 and 17)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Annotated

from fastapi import Depends, Request

# backend/app/config.py -> the repo root is two folders up from `app`.
REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = REPO_ROOT / "data" / "accountable.db"


class ConfigError(RuntimeError):
    """The environment asks for something the app refuses to do."""


def same_path(a: Path, b: Path) -> bool:
    """Compare two paths by their full resolved form, ignoring case on Windows."""
    return os.path.normcase(str(a.resolve())) == os.path.normcase(str(b.resolve()))


@dataclass(frozen=True)
class Settings:
    db_path: Path
    test_mode: bool = False
    fixed_today: date | None = None

    def today(self) -> date:
        """Today's date. The server owns it, and the browser reads it from /api/meta."""
        return self.fixed_today or date.today()

    def now(self) -> datetime:
        """The current moment in UTC. In test mode the date is fixed and the time of day is real."""
        real = datetime.now(UTC)
        if self.fixed_today is None:
            return real
        return datetime.combine(self.fixed_today, real.timetz())


def _flag(value: str | None) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes"}


def load_settings(environ: dict[str, str] | None = None) -> Settings:
    env = os.environ if environ is None else environ
    test_mode = _flag(env.get("ACCOUNTABLE_TEST_MODE"))

    raw_db = (env.get("ACCOUNTABLE_DB") or "").strip()
    if raw_db:
        db_path = Path(raw_db)
        if not db_path.is_absolute():
            # A relative path counts from the repo root, so it means the same from any folder.
            db_path = REPO_ROOT / db_path
    else:
        db_path = DEFAULT_DB_PATH
    db_path = db_path.resolve()

    # ACCOUNTABLE_TODAY is honoured only in test mode.
    fixed_today = None
    raw_today = (env.get("ACCOUNTABLE_TODAY") or "").strip()
    if test_mode and raw_today:
        try:
            fixed_today = date.fromisoformat(raw_today)
        except ValueError as error:
            raise ConfigError(
                f"ACCOUNTABLE_TODAY must look like 2026-06-15, not {raw_today!r}"
            ) from error

    # Test mode must never open the real database, even if a fixture is wrong (RUN-5).
    if test_mode and same_path(db_path, DEFAULT_DB_PATH):
        raise ConfigError(
            "Test mode will not open data/accountable.db. Set ACCOUNTABLE_DB to a separate file."
        )

    return Settings(db_path=db_path, test_mode=test_mode, fixed_today=fixed_today)


def _now(request: Request) -> datetime:
    return request.app.state.settings.now()


def _today(request: Request) -> date:
    return request.app.state.settings.today()


# Dependencies for the routers. They pass the time to the services, which keep no global clock.
Now = Annotated[datetime, Depends(_now)]
Today = Annotated[date, Depends(_today)]
