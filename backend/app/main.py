"""The app factory. Importing this module opens no database."""

from __future__ import annotations

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import Engine

from app import meta, testing
from app.activities.router import router as activities_router
from app.auth import standin
from app.auth.person import signed_in_email
from app.auth.router import router as auth_router
from app.auth.tokens import TokenChecker, supabase_checker
from app.config import ConfigError, Settings, load_settings
from app.contacts.router import router as contacts_router
from app.copilot.model import Model, OpenRouter
from app.copilot.router import router as copilot_router
from app.copilot.standin import StandinModel
from app.dashboard.router import router as dashboard_router
from app.db import engine_for, make_engine, transaction
from app.deals.router import router as deals_router
from app.errors import FieldInvalid, NotFound, RuleBroken
from app.migrate import upgrade
from app.organizations.router import router as organizations_router
from app.search.router import router as search_router
from app.seed.generate import reset

# The names this computer goes by. A request under any other name is a web page trying to reach the app (DNS rebinding).
ALLOWED_HOSTS = ["localhost", "127.0.0.1"]

# Every one of these needs a sign-in.
API_ROUTERS = (
    meta.router,
    auth_router,
    organizations_router,
    contacts_router,
    deals_router,
    activities_router,
    dashboard_router,
    search_router,
    copilot_router,
)


def prepare_database(engine: Engine, settings: Settings, *, fill_if_new: bool) -> None:
    """Run the migrations, and load the sample data into a database that had no tables (RUN-2, RUN-9).

    It is one transaction, so an interrupted start leaves nothing behind and is tried again next time.
    """
    with transaction(engine, writes=True) as conn:
        if upgrade(conn) and fill_if_new:
            reset(conn, settings.today(), settings.now())


def _create_with_sample_data(settings: Settings) -> None:
    """Build the first SQLite database beside its place, and move it there once it is full (RUN-2).

    A start that is interrupted leaves no database behind, so the next start tries again.
    """
    path = settings.db_path
    building = path.with_name(f"{path.name}.new")
    # SQLite would read the log of a deleted or half-built database into the new one.
    for name in (
        building.name,
        f"{building.name}-wal",
        f"{building.name}-shm",
        f"{path.name}-wal",
        f"{path.name}-shm",
    ):
        path.with_name(name).unlink(missing_ok=True)
    engine = make_engine(building)
    try:
        prepare_database(engine, settings, fill_if_new=True)
    finally:
        engine.dispose()  # closing the last connection writes the log into the file
    building.replace(path)


def open_database(settings: Settings) -> Engine:
    """The engine for a database that is up to date and, if it is new, holds the sample data."""
    on_postgres = settings.database_url is not None
    # For SQLite, "no database" means no file. An empty file that exists stays empty (RUN-2).
    if not on_postgres and not settings.db_path.exists():
        _create_with_sample_data(settings)
    engine = engine_for(settings)
    prepare_database(engine, settings, fill_if_new=on_postgres)
    return engine


def _token_checker(settings: Settings) -> TokenChecker:
    if settings.test_mode:
        return standin.checker()
    missing = settings.missing_sign_in_settings()
    if missing:
        raise ConfigError(f"Set {' and '.join(missing)} in .env or the environment.")
    assert settings.supabase_url is not None
    return supabase_checker(settings.supabase_url)


def _copilot_model(settings: Settings) -> Model | None:
    """None without a key, so the panel can say so (CPL-14)."""
    if settings.test_mode:
        return StandinModel()
    if settings.openrouter_api_key is None:
        return None
    return OpenRouter(settings.openrouter_api_key, settings.copilot_model)


def _add_web_app(app: FastAPI, folder: Path) -> None:
    """Serve the built web app, so one address does everything (RUN-10). It holds no data."""
    folder = folder.resolve()
    app.mount("/assets", StaticFiles(directory=folder / "assets"))

    @app.get("/{path:path}", include_in_schema=False)
    def web_app(path: str) -> FileResponse:
        if path == "api" or path.startswith("api/"):
            raise HTTPException(404)
        file = (folder / path).resolve()
        if file.is_file() and file.is_relative_to(folder) and file.name != "index.html":
            return FileResponse(file)
        # Every other address is a page of the app. Its browser asks again, so a new build shows.
        return FileResponse(folder / "index.html", headers={"Cache-Control": "no-cache"})


def create_app(settings: Settings | None = None, *, web_app: Path | None = None) -> FastAPI:
    settings = settings or load_settings()
    token_checker = _token_checker(settings)  # before the database, so a bad setup changes nothing
    engine = open_database(settings)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncGenerator[None]:
        yield
        engine.dispose()

    # The pages that list every route are for working on the app. Served to the outside, it leaves them out.
    schema_url = None if web_app else "/openapi.json"
    app = FastAPI(title="Accountable", lifespan=lifespan, openapi_url=schema_url)
    app.state.settings = settings
    app.state.engine = engine
    app.state.token_checker = token_checker
    app.state.copilot_model = _copilot_model(settings)
    hosts = ALLOWED_HOSTS + ([settings.render_host] if settings.render_host else [])
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=hosts)

    @app.exception_handler(RuleBroken)
    async def _rule_broken(_request: Request, error: RuleBroken) -> JSONResponse:
        return JSONResponse(status_code=409, content=error.body())

    @app.exception_handler(NotFound)
    async def _not_found(_request: Request, error: NotFound) -> JSONResponse:
        return JSONResponse(status_code=404, content={"detail": error.detail})

    @app.exception_handler(FieldInvalid)
    async def _field_invalid(_request: Request, error: FieldInvalid) -> JSONResponse:
        problem = {"type": "value_error", "loc": ["body", error.field], "msg": error.message}
        return JSONResponse(status_code=422, content={"detail": [problem]})

    @app.exception_handler(RequestValidationError)
    async def _invalid(_request: Request, error: RequestValidationError) -> JSONResponse:
        # FastAPI's usual 422 shape, with pydantic's "Value error, " prefix taken off the messages.
        problems = [
            {**item, "msg": str(item.get("msg", "")).removeprefix("Value error, ")}
            for item in error.errors()
        ]
        return JSONResponse(
            status_code=422,
            content={"detail": jsonable_encoder(problems, custom_encoder={Exception: str})},
        )

    for router in API_ROUTERS:
        app.include_router(router, dependencies=[Depends(signed_in_email)])
    if settings.test_mode:
        app.include_router(testing.router)
        app.include_router(standin.router)
    if web_app:
        _add_web_app(app, web_app)
    return app
