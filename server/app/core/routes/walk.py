"""Look at every route that the finished application serves."""

from collections.abc import Iterator

from fastapi import FastAPI
from fastapi.routing import iter_route_contexts

from app.core.routes.gated import GatedRoute


class RouteRefusedError(Exception):
    """The application serves a route that it may not serve. It must not start."""


def _served(app: FastAPI) -> Iterator[tuple[str, object]]:
    # The documentation pages, which exist in development only.
    pages = {app.openapi_url, app.docs_url, app.redoc_url, app.swagger_ui_oauth2_redirect_url}
    for context in iter_route_contexts(app.routes):
        path = context.path or ""
        if path not in pages:
            yield path, context.route


def undeclared_routes(app: FastAPI) -> list[str]:
    """The gate refuses these to everybody. In CI even one fails the build."""
    return [
        path
        for path, route in _served(app)
        if not isinstance(route, GatedRoute) or route.declaration is None
    ]


def check_served_routes(app: FastAPI, *, live: bool) -> None:
    """Refuse to start with a route that passes no gate, or on live with a test-only one."""
    problems = []
    for path, route in _served(app):
        if not isinstance(route, GatedRoute):
            problems.append(f"{path} does not pass the gate.")
        elif live and route.declaration is not None and route.declaration.test_only:
            problems.append(f"{path} is for tests only and may not exist on live.")
    if problems:
        raise RouteRefusedError("The server cannot start. " + " ".join(problems))
