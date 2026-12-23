"""The outermost layer of every request: its ID, its one log line and the last catch."""

import logging
import time
from collections.abc import Callable, Mapping
from typing import Any

from fastapi import FastAPI, Request
from fastapi.routing import iter_route_contexts
from starlette.datastructures import Headers, MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.errors.handlers import error_response
from app.core.request.client_headers import client_fields
from app.core.request_id import start_request

_logger = logging.getLogger("app.request")


def route_templates(app: FastAPI) -> dict[Callable[..., Any], str]:
    """The full declared path of every route, by its function.

    The route in the request's scope knows its path only from its own router down.
    """
    return {
        context.endpoint: context.path
        for context in iter_route_contexts(app.routes)
        if context.endpoint is not None and context.path is not None
    }


def asked_route(request: Request) -> dict[str, str]:
    """The route of this request as an audit row names it: by its declared path."""
    declared: str = request.app.state.route_templates[request.scope["endpoint"]]
    return {"route": declared, "method": request.method.lower()}


class RequestMiddleware:
    """Pure ASGI, so that it also sees what the framework itself answers."""

    def __init__(self, app: ASGIApp, templates: Mapping[Callable[..., Any], str]) -> None:
        self._app = app
        self._templates = templates

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return

        request_id = start_request()
        started = time.perf_counter()
        status: int | None = None

        async def send_with_id(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                MutableHeaders(scope=message)["X-Request-Id"] = request_id
            await send(message)

        try:
            await self._app(scope, receive, send_with_id)
        except Exception:
            _logger.exception("unhandled_exception")
            if status is not None:
                # Part of an answer has gone out. Only the server can close the connection now.
                raise
            await error_response("internal_error")(scope, receive, send_with_id)
        finally:
            _logger.info(
                "request",
                extra={
                    "fields": {
                        # The declared path. The path asked for can hold anything.
                        "route": self._templates.get(scope.get("endpoint", None)),
                        "method": scope["method"],
                        "status": status,
                        "ms": round((time.perf_counter() - started) * 1000, 1),
                        **client_fields(Headers(scope=scope)),
                    }
                },
            )
