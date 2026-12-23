"""Settings, read from the environment and `.env` when `create_app()` runs (RUN-7)."""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from dotenv import dotenv_values
from fastapi import Depends, Request

# backend/app/config.py -> the repo root is two folders up from `app`.
REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = REPO_ROOT / "data" / "accountable.db"
ENV_FILE = REPO_ROOT / ".env"
DEFAULT_TIME_ZONE = "Europe/Berlin"
DEFAULT_COPILOT_MODEL = "openrouter/free"
BERLIN = ZoneInfo(DEFAULT_TIME_ZONE)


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
    time_zone: ZoneInfo = BERLIN
    database_url: str | None = field(default=None, repr=False)  # it holds the password
    supabase_url: str | None = None
    supabase_publishable_key: str | None = None
    render_host: str | None = None  # the onrender.com name, set by Render
    openrouter_api_key: str | None = field(default=None, repr=False)
    copilot_model: str = DEFAULT_COPILOT_MODEL

    def today(self) -> date:
        """Today's date in the team time zone (RUN-8). The browser reads it from /api/meta."""
        return self.fixed_today or datetime.now(self.time_zone).date()

    def now(self) -> datetime:
        """The current moment in UTC. In test mode the date is fixed and the time of day is real."""
        if self.fixed_today is None:
            return datetime.now(UTC)
        # The fixed date is the team's date, so the time of day is the team's too.
        time_of_day = datetime.now(self.time_zone).timetz()
        return datetime.combine(self.fixed_today, time_of_day).astimezone(UTC)

    def missing_sign_in_settings(self) -> list[str]:
        """The names of the settings a normal run needs and doesn't have (RUN-1)."""
        wanted = {
            "SUPABASE_URL": self.supabase_url,
            "SUPABASE_PUBLISHABLE_KEY": self.supabase_publishable_key,
        }
        return [name for name, value in wanted.items() if not value]


def _flag(value: str | None) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes"}


def _text(env: Mapping[str, str], name: str) -> str | None:
    return env.get(name, "").strip() or None


def _database_path(raw: str | None) -> Path:
    if raw is None:
        return DEFAULT_DB_PATH.resolve()
    path = Path(raw)
    # A relative path counts from the repo root, so it means the same from any folder.
    return (path if path.is_absolute() else REPO_ROOT / path).resolve()


def _time_zone(name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(name or DEFAULT_TIME_ZONE)
    except (ZoneInfoNotFoundError, ValueError) as error:
        raise ConfigError(f"ACCOUNTABLE_TIME_ZONE is not a time zone: {name!r}") from error


def _fixed_today(raw: str | None) -> date | None:
    if raw is None:
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError as error:
        raise ConfigError(f"ACCOUNTABLE_TODAY must look like 2026-06-15, not {raw!r}") from error


def load_settings(
    environ: Mapping[str, str] | None = None, env_file: Path | None = None
) -> Settings:
    """Read the settings. With no arguments they come from the environment and the repo's `.env`.

    A value in the environment wins over one in the file. Test mode never reads the file, and never
    uses the database, sign-in or Copilot settings, so a test can't reach Supabase or a model (RUN-5).
    """
    if environ is None:
        environ, env_file = os.environ, ENV_FILE
    test_mode = _flag(environ.get("ACCOUNTABLE_TEST_MODE"))

    env = dict(environ)
    if env_file and not test_mode:
        from_file = {name: value for name, value in dotenv_values(env_file).items() if value}
        env = {**from_file, **env}

    db_path = _database_path(_text(env, "ACCOUNTABLE_DB"))
    # Test mode must never open the real database, even if a fixture is wrong (RUN-5).
    if test_mode and same_path(db_path, DEFAULT_DB_PATH):
        raise ConfigError(
            "Test mode will not open data/accountable.db. Set ACCOUNTABLE_DB to a separate file."
        )

    supabase_url = None if test_mode else _text(env, "SUPABASE_URL")
    return Settings(
        db_path=db_path,
        test_mode=test_mode,
        # ACCOUNTABLE_TODAY is honoured only in test mode.
        fixed_today=_fixed_today(_text(env, "ACCOUNTABLE_TODAY")) if test_mode else None,
        time_zone=_time_zone(_text(env, "ACCOUNTABLE_TIME_ZONE")),
        database_url=None if test_mode else _text(env, "DATABASE_URL"),
        supabase_url=supabase_url.rstrip("/") if supabase_url else None,
        supabase_publishable_key=None if test_mode else _text(env, "SUPABASE_PUBLISHABLE_KEY"),
        render_host=_text(env, "RENDER_EXTERNAL_HOSTNAME"),
        openrouter_api_key=None if test_mode else _text(env, "OPENROUTER_API_KEY"),
        copilot_model=(None if test_mode else _text(env, "COPILOT_MODEL")) or DEFAULT_COPILOT_MODEL,
    )


def _now(request: Request) -> datetime:
    return request.app.state.settings.now()


def _today(request: Request) -> date:
    return request.app.state.settings.today()


# Dependencies for the routers. They pass the time to the services, which keep no global clock.
Now = Annotated[datetime, Depends(_now)]
Today = Annotated[date, Depends(_today)]
