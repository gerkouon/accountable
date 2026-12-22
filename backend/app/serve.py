"""`npm start`: the built web app and the API from one address, the way Render runs it (RUN-10)."""

from __future__ import annotations

import os
from pathlib import Path

import uvicorn

from app.config import REPO_ROOT, ConfigError, Settings, load_settings
from app.main import create_app

WEB_APP = REPO_ROOT / "frontend" / "dist"


def check_ready(settings: Settings, web_app: Path) -> None:
    """Refuse to serve a set-up that would lose data or show nothing."""
    if settings.test_mode:
        raise ConfigError("npm start doesn't run in test mode.")
    if not settings.database_url:
        raise ConfigError("Set DATABASE_URL. Without it the data goes in a file Render would wipe.")
    if not (web_app / "index.html").is_file():
        raise ConfigError("Run npm run build first.")


def main() -> int:
    try:
        settings = load_settings()
        check_ready(settings, WEB_APP)
        app = create_app(settings, web_app=WEB_APP)
    except ConfigError as error:
        print(error)
        return 1
    # On Render the app is reached from outside the machine. Anywhere else, only from this computer.
    host = "0.0.0.0" if settings.render_host else "127.0.0.1"
    uvicorn.run(app, host=host, port=int(os.environ.get("PORT", "8000")))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
