"""The app factory. Importing this module opens no database (plan, call 2)."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app import meta, testing
from app.config import Settings, load_settings
from app.db import make_engine
from app.activities.router import router as activities_router
from app.contacts.router import router as contacts_router
from app.dashboard.router import router as dashboard_router
from app.deals.router import router as deals_router
from app.errors import FieldInvalid, NotFound, RuleBroken
from app.organizations.router import router as organizations_router
from app.seed.generate import reset
from app.tables import create_tables


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    first_start = not settings.db_path.exists()  # "No database" means no file (call 13).
    engine = make_engine(settings.db_path)
    create_tables(engine)
    if first_start:
        # A missing file means a first start, so it gets the sample data. An empty file that exists stays empty (RUN-2).
        with engine.begin() as conn:
            reset(conn, settings.today(), settings.now())

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        yield
        engine.dispose()

    app = FastAPI(title="Accountable", lifespan=lifespan)
    app.state.settings = settings
    app.state.engine = engine
    app.state.first_start = first_start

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
        problems = [{**item, "msg": str(item.get("msg", "")).removeprefix("Value error, ")} for item in error.errors()]
        return JSONResponse(status_code=422, content={"detail": jsonable_encoder(problems, custom_encoder={Exception: str})})

    app.include_router(meta.router)
    app.include_router(organizations_router)
    app.include_router(contacts_router)
    app.include_router(deals_router)
    app.include_router(activities_router)
    app.include_router(dashboard_router)
    if settings.test_mode:
        app.include_router(testing.router)
    return app
