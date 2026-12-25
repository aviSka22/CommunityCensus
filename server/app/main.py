"""Build the application."""

import os
from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from typing import Any

from fastapi import APIRouter, Depends, FastAPI
from fastapi.routing import APIRoute
from sqlalchemy import Engine

from app.core import health
from app.core.areas import routes as places
from app.core.config import Settings, load_settings
from app.core.db import checks, make_engine
from app.core.errors import ErrorResponse, install_error_handlers
from app.core.files import FileStore, make_file_store
from app.core.request import RequestMiddleware, declare_client_headers, route_templates
from app.core.routes import check_served_routes, member_of
from app.core.settings import ConfigTable
from app.core.testing import RequestRecorder
from app.modules.forms import routes as forms
from app.modules.people import routes as people
from app.modules.quality.already_counted import routes as already_counted
from app.modules.signin import routes as signin
from app.modules.signin import step_up
from app.modules.signin.otp import OtpService
from app.modules.signin.sessions import SessionService, no_roles
from app.modules.signin.sms import SmsProvider, make_sms_provider
from app.modules.sync import faults, own_entries
from app.modules.sync import routes as sync
from app.modules.sync.receipts import ReceiptSigner
from app.modules.sync.resolver import uploader_of
from migrations.upgrade import known_revisions

# What any route can answer. Declared so that the contract holds our shape, not the framework's.
_ANY_ROUTE_ANSWERS: dict[int | str, dict[str, Any]] = {
    422: {"model": ErrorResponse, "description": "The request is not correct"},
    500: {"model": ErrorResponse, "description": "The server failed"},
}


def _operation_id(route: APIRoute) -> str:
    """The function's own name, so that the app's generated types read well."""
    return route.name


def _version_one(extra: Sequence[APIRouter]) -> APIRouter:
    """Version 1 of the interface. It stays alive for the whole census: add, never break."""
    router = APIRouter(
        prefix="/v1",
        dependencies=[Depends(declare_client_headers)],
        responses=_ANY_ROUTE_ANSWERS,
    )
    for module in (
        health.router, signin.router, step_up.router, people.router, forms.router, places.router,
        sync.router, own_entries.router, already_counted.router, *extra,
    ):  # fmt: skip
        router.include_router(module)
    return router


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    yield
    app.state.engine.dispose()


def _add_readiness_checks(app: FastAPI, settings: Settings) -> None:
    """In this order: with the database away there is no point in asking the rest."""
    engine: Engine = app.state.engine
    live = settings.environment == "live"
    readiness = app.state.readiness = health.ReadinessChecks()
    readiness.add("database", lambda: checks.answers(engine))
    readiness.add("schema", checks.schema_reader(engine, known_revisions()), needs="database")
    readiness.add("logins", lambda: not checks.login_problems(engine, live=live), needs="database")
    readiness.add("ledger_head", lambda: checks.ledger_head_fits(engine), needs="schema")
    readiness.add("config", app.state.config_table.complete, needs="schema")
    readiness.add("file_store", app.state.file_store.answers)


def create_app(
    settings: Settings | None = None,
    *,
    extra: Sequence[APIRouter] = (),
    file_store: FileStore | None = None,
    sms_provider: SmsProvider | None = None,
) -> FastAPI:
    """Opens no connection. The arguments after the settings are for tests only.

    Refuses to build with a ``ConfigurationError`` or a ``RouteRefusedError``.
    """
    settings = settings or load_settings(os.environ)
    docs = settings.api_docs_enabled
    app = FastAPI(
        title="CommunityCensus",
        version="1",
        openapi_url="/v1/openapi.json" if docs else None,
        docs_url="/v1/docs" if docs else None,
        redoc_url=None,
        generate_unique_id_function=_operation_id,
        lifespan=_lifespan,
    )
    app.state.settings = settings
    app.state.engine = make_engine(
        settings.database_url_app.get_secret_value(), pool_size=settings.db_pool_api
    )
    app.state.config_table = ConfigTable(app.state.engine)
    app.state.file_store = file_store or make_file_store(settings)
    app.state.otp = OtpService(
        app.state.config_table,
        sms_provider or make_sms_provider(settings),
        settings.otp_hash_key,
        settings.otp_sms_app_hash,
    )
    app.state.sessions = SessionService(app.state.config_table, no_roles)
    app.state.receipt_signer = ReceiptSigner(settings.receipt_signing_key)
    app.state.resolvers = {"member": member_of, "device-upload": uploader_of}
    _add_readiness_checks(app, settings)

    install_error_handlers(app)
    if settings.fault_switches_enabled:
        extra = [*extra, faults.router]
    if settings.environment != "live":
        extra = [*extra, step_up.probe_router]
    app.include_router(_version_one(extra))
    check_served_routes(app, live=settings.environment == "live")
    app.state.route_templates = route_templates(app)
    if settings.request_recorder_dir is not None:
        app.add_middleware(RequestRecorder, folder=settings.request_recorder_dir)
    app.add_middleware(RequestMiddleware, templates=app.state.route_templates)
    return app
