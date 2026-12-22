"""The gate that every route passes, and the one transaction of a request.

The gate runs before the body is read, so a refused caller costs next to nothing. The handler
gets a database session with ``db: Db``. It is committed before the answer leaves: whoever has
an answer in hand has its effect in the database.
"""

import logging
from collections.abc import Callable, Coroutine
from typing import Annotated, Any, override

from fastapi import APIRouter, Depends, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.routing import APIRoute
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core import audit
from app.core.actor import acting_as
from app.core.db import transaction
from app.core.errors import ApiError, ErrorResponse
from app.core.idempotency import REPEAT_KEY_PARAMETER, answer_once
from app.core.routes.callers import NOBODY, Caller, caller_key
from app.core.routes.declaration import Declaration, declaration_of

_logger = logging.getLogger("app.routes")

type _Handler = Callable[[Request], Coroutine[Any, Any, Response]]

_READING_METHODS = {"GET", "HEAD"}


def _session_of(request: Request) -> Session:
    db: Session = request.state.db
    return db


Db = Annotated[Session, Depends(_session_of)]


class GatedRoute(APIRoute):
    """A route that asks its declaration first. Without one it refuses everybody."""

    declaration: Declaration | None

    def __init__(self, path: str, endpoint: Callable[..., Any], **rest: Any) -> None:  # noqa: ANN401
        self.declaration = declaration_of(endpoint)
        if self.declaration is not None:
            _add_to_contract(self.declaration, rest)
        super().__init__(path, endpoint, **rest)
        if self.declaration is not None:
            reads = set(self.methods or ()) <= _READING_METHODS
            if reads == self.declaration.write:
                raise ValueError(f"{path}: a GET, and only a GET, is declared as a read")

    @override
    def get_route_handler(self) -> _Handler:
        handler = super().get_route_handler()

        async def gated(request: Request) -> Response:
            try:
                caller = await run_in_threadpool(_admit, request, self.declaration)
            except ApiError as refusal:
                await run_in_threadpool(_record_refusal, request, refusal.entry.code)
                raise
            request.state.caller = caller
            with acting_as(caller.actor()):
                return await _in_one_transaction(request, self.declaration, handler)

        return gated


def _add_to_contract(declaration: Declaration, route: dict[str, Any]) -> None:
    answers: dict[int, str] = {}
    if declaration.route_class != "public":
        answers |= {401: "Nobody is signed in", 403: "This caller may not do this"}
    if declaration.repeat == "key":
        answers |= {400: "The Idempotency-Key is missing", 409: "The key was used for another"}
        extra = dict(route.get("openapi_extra") or {})
        extra["parameters"] = [*extra.get("parameters", []), REPEAT_KEY_PARAMETER]
        route["openapi_extra"] = extra
    described = {
        status: {"model": ErrorResponse, "description": text} for status, text in answers.items()
    }
    route["responses"] = {**described, **(route.get("responses") or {})}


def _admit(request: Request, declaration: Declaration | None) -> Caller:
    if declaration is None:
        raise ApiError("not_allowed")
    if declaration.route_class == "public":
        return NOBODY
    caller: Caller = request.app.state.resolvers[declaration.route_class](request)
    return caller


def _record_refusal(request: Request, reason: str) -> None:
    """One audit row for each refusal. If it cannot be written, the refusal stands all the same."""
    detail = {
        "route": request.app.state.route_templates[request.scope["endpoint"]],
        "method": request.method.lower(),
    }
    try:
        with acting_as(NOBODY.actor()), transaction(request.app.state.engine) as db:
            audit.write(db, "access.refused", outcome="refused", reason_code=reason, detail=detail)
    except SQLAlchemyError:
        _logger.exception("refusal_not_recorded")


async def _in_one_transaction(
    request: Request, declaration: Declaration | None, handler: _Handler
) -> Response:
    """Commit when the handler has answered; roll back when anything raised."""
    # Opens no connection until the handler uses it.
    db = Session(request.app.state.engine, expire_on_commit=False)
    request.state.db = db
    try:
        if declaration is not None and declaration.repeat == "key":
            who = caller_key(request, request.state.caller)
            response = await answer_once(request, db, who, handler)
        else:
            response = await handler(request)
        if db.in_transaction():
            await run_in_threadpool(db.commit)
        return response
    finally:
        if db.in_transaction():
            await run_in_threadpool(db.close)


def gated_router(prefix: str, tag: str) -> APIRouter:
    """The router of one module. A route of any other kind stops the server from starting."""
    return APIRouter(prefix=prefix, tags=[tag], route_class=GatedRoute)
