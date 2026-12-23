"""The gate that every route passes, and the one transaction of a request.

The gate runs before the body is read, so a refused caller costs next to nothing. The handler
gets a database session with ``db: Db``. It is committed before the answer leaves: whoever has
an answer in hand has its effect in the database.
"""

import asyncio
import logging
import time
from collections.abc import Callable, Coroutine, Iterator
from functools import partial
from typing import Annotated, Any, override

from fastapi import APIRouter, Depends, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.dependencies.models import Dependant
from fastapi.routing import APIRoute
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core import audit
from app.core.actor import acting_as
from app.core.db import take_back, transaction
from app.core.errors import ApiError, ErrorResponse
from app.core.idempotency import REPEAT_KEY_PARAMETER, answer_once
from app.core.request import asked_route
from app.core.routes.body import ENCODING_PARAMETER, opened, read
from app.core.routes.callers import NOBODY, UPLOAD_CREDENTIAL_PARAMETER, Caller, caller_key
from app.core.routes.declaration import Declaration, declaration_of
from app.core.stepup import STEP_UP_PARAMETERS, require_step_up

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
            needs = list(_with_all_below(self.dependant))
            if self.declaration.step_up != any(one.call is require_step_up for one in needs):
                raise ValueError(f"{path}: step_up=True and a StepUp of the function go together")
            if self.declaration.step_up and any(one.query_params for one in needs):
                raise ValueError(f"{path}: no step-up proof covers what stands in a query")

    @override
    def get_route_handler(self) -> _Handler:
        handler = super().get_route_handler()
        floor = self.declaration.answer_floor if self.declaration else None

        async def gated(request: Request) -> Response:
            waiting_since = time.monotonic()
            try:
                caller = await run_in_threadpool(_admit, request, self.declaration)
            except ApiError as refusal:
                await run_in_threadpool(_record_refusal, request, refusal.entry.code)
                raise
            request.state.caller = caller
            if self.declaration is not None and self.declaration.write:
                began = time.monotonic()
                largest = self.declaration.largest_body
                body = await read(request, largest)
                # A slow connection is not the server's doing, and takes nothing from its time.
                waiting_since += time.monotonic() - began
                request = await opened(request, body, largest)
            request.state.waiting_since = waiting_since
            with acting_as(caller.actor()):
                return await _in_one_transaction(request, self.declaration, handler)

        return gated if floor is None else _never_sooner(floor, gated)


def _with_all_below(dependant: Dependant) -> Iterator[Dependant]:
    yield dependant
    for one in dependant.dependencies:
        yield from _with_all_below(one)


def _add_to_contract(declaration: Declaration, route: dict[str, Any]) -> None:
    answers: dict[int, str] = {}
    headers: list[dict[str, Any]] = []
    if declaration.route_class != "public":
        answers |= {401: "Nobody is signed in", 403: "This caller may not do this"}
    if declaration.route_class == "device-upload":
        headers.append(UPLOAD_CREDENTIAL_PARAMETER)
    if declaration.repeat == "key":
        answers |= {400: "The Idempotency-Key is missing", 409: "The key was used for another"}
        headers.append(REPEAT_KEY_PARAMETER)
    if declaration.write:
        answers |= {413: "The body is too large"}
        headers.append(ENCODING_PARAMETER)
    if declaration.step_up:
        answers |= {403: "This caller may not do this, or the proof is missing or not good"}
        headers += STEP_UP_PARAMETERS
    if headers:
        extra = dict(route.get("openapi_extra") or {})
        extra["parameters"] = [*extra.get("parameters", []), *headers]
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
    detail = asked_route(request)
    try:
        with acting_as(NOBODY.actor()), transaction(request.app.state.engine) as db:
            audit.write(db, "access.refused", outcome="refused", reason_code=reason, detail=detail)
    except SQLAlchemyError:
        _logger.exception("refusal_not_recorded")


def _never_sooner(floor: str, handler: _Handler) -> _Handler:
    """Every answer, a refusal too, leaves when the floor has passed. Nothing is held till then."""

    async def waiting(request: Request) -> Response:
        started = time.monotonic()
        try:
            return await handler(request)
        finally:
            least: int = await run_in_threadpool(request.app.state.config_table.integer, floor)
            await asyncio.sleep(started + least / 1000 - time.monotonic())

    return waiting


async def _answer(handler: _Handler, request: Request) -> Response:
    """An error that keeps its work is an answer like any other, so the work is committed."""
    try:
        return await handler(request)
    except ApiError as error:
        if not error.keeps_work:
            raise
        return error.response()


async def _in_one_transaction(
    request: Request, declaration: Declaration | None, handler: _Handler
) -> Response:
    """Commit when the handler has answered; take everything back when anything raised."""
    # Opens no connection until the handler uses it.
    db = Session(request.app.state.engine, expire_on_commit=False)
    request.state.db = db
    try:
        if declaration is not None and declaration.repeat == "key":
            who = caller_key(request, request.state.caller)
            response = await answer_once(request, db, who, partial(_answer, handler))
        else:
            response = await _answer(handler, request)
        if db.in_transaction():
            await run_in_threadpool(db.commit)
    except Exception:
        await run_in_threadpool(take_back, request.app.state.engine, db)
        raise
    finally:
        if db.in_transaction():
            await run_in_threadpool(db.close)
    return response


def gated_router(prefix: str, tag: str) -> APIRouter:
    """The router of one module. A route of any other kind stops the server from starting."""
    return APIRouter(prefix=prefix, tags=[tag], route_class=GatedRoute)
