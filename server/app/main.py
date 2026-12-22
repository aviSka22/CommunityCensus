"""Build the application."""

import os
from typing import Any

from fastapi import APIRouter, Depends, FastAPI
from fastapi.routing import APIRoute

from app.core import health
from app.core.config import Settings, load_settings
from app.core.errors import ErrorResponse, install_error_handlers
from app.core.request import RequestMiddleware, declare_client_headers, route_templates

# What any route can answer. Declared so that the contract holds our shape, not the framework's.
_ANY_ROUTE_ANSWERS: dict[int | str, dict[str, Any]] = {
    422: {"model": ErrorResponse, "description": "The request is not correct"},
    500: {"model": ErrorResponse, "description": "The server failed"},
}


def _operation_id(route: APIRoute) -> str:
    """The function's own name, so that the app's generated types read well."""
    return route.name


def _version_one() -> APIRouter:
    """Version 1 of the interface. It stays alive for the whole census: add, never break."""
    router = APIRouter(
        prefix="/v1",
        dependencies=[Depends(declare_client_headers)],
        responses=_ANY_ROUTE_ANSWERS,
    )
    router.include_router(health.router)
    return router


def create_app(settings: Settings | None = None) -> FastAPI:
    """Refuses to build with a ``ConfigurationError`` when a setting is missing or wrong."""
    settings = settings or load_settings(os.environ)
    docs = settings.api_docs_enabled
    app = FastAPI(
        title="CommunityCensus",
        version="1",
        openapi_url="/v1/openapi.json" if docs else None,
        docs_url="/v1/docs" if docs else None,
        redoc_url=None,
        generate_unique_id_function=_operation_id,
    )
    app.state.settings = settings
    app.state.readiness = health.ReadinessChecks()
    app.state.readiness.add("config", lambda: isinstance(app.state.settings, Settings))

    install_error_handlers(app)
    app.include_router(_version_one())
    app.add_middleware(RequestMiddleware, templates=route_templates(app))
    return app
