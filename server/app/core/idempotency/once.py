"""Run a write once for each key, and give a repeat the first answer, byte for byte.

The key row goes in first and the answer is stored in it, both in the transaction of the work
itself. So a row that can be seen always holds an answer, a second request with the same key
waits for the first one, and a write that failed leaves its key free.
"""

import re
from collections.abc import Callable, Coroutine
from dataclasses import dataclass
from typing import Any

from fastapi import Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.keyed_hash import keyed_hash

_HEADER = "Idempotency-Key"
_LONGEST = 64
_FORM = re.compile(r"[\x21-\x7e]+")

REPEAT_KEY_PARAMETER: dict[str, Any] = {
    "name": _HEADER,
    "in": "header",
    "required": True,
    "description": "Made by the app for this one action. A repeat sends the same key again.",
    "schema": {"type": "string", "minLength": 8, "maxLength": _LONGEST},
}

_CLAIM = text("""
    INSERT INTO idempotency_key (caller_key, route, idem_key, request_hash)
    VALUES (:caller_key, :route, :idem_key, :request_hash)
    ON CONFLICT (caller_key, route, idem_key) DO NOTHING
    RETURNING id
""")
_FIRST = text("""
    SELECT request_hash, status_code, response::text AS body
    FROM idempotency_key
    WHERE caller_key = :caller_key AND route = :route AND idem_key = :idem_key
""")
_STORE = text("""
    UPDATE idempotency_key
    SET status_code = :status_code, response = CAST(:body AS json), completed_at = now()
    WHERE id = :id
""")


@dataclass(frozen=True, slots=True)
class _FirstAnswer:
    status_code: int
    body: str | None

    def response(self) -> Response:
        if self.body is None:
            return Response(status_code=self.status_code)
        return Response(self.body, self.status_code, media_type=JSONResponse.media_type)


async def answer_once(
    request: Request,
    db: Session,
    caller_key: str,
    handler: Callable[[Request], Coroutine[Any, Any, Response]],
) -> Response:
    """The caller of this function commits."""
    key = request.headers.get(_HEADER, "")
    shortest = await run_in_threadpool(
        request.app.state.config_table.integer, "repeat_key.min_length"
    )
    if not (shortest <= len(key) <= _LONGEST and _FORM.fullmatch(key)):
        raise ApiError("repeat_key_required")
    claim = {
        "caller_key": caller_key,
        "route": f"{request.method} {request.app.state.route_templates[request.scope['endpoint']]}",
        "idem_key": key,
        "request_hash": _request_hash(request, await request.body()),
    }
    taken = await run_in_threadpool(_claim, db, claim)
    if isinstance(taken, _FirstAnswer):
        return taken.response()
    response = await handler(request)
    await run_in_threadpool(_store, db, taken, response)
    return response


def _request_hash(request: Request, body: bytes) -> str:
    """Over the path as asked for too: the same body for another record is another request.

    With the key, because the body can be a mobile number and nothing else.
    """
    asked = f"{request.url.path}?{request.url.query}\n".encode()
    return keyed_hash(request.app.state.settings.identifier_hash_key, asked + body)


def _claim(db: Session, claim: dict[str, str]) -> int | _FirstAnswer:
    """The new row's ID, or the first answer. Waits while the first request is running."""
    while True:
        new = db.execute(_CLAIM, claim).scalar()
        if new is not None:
            return int(new)
        first = db.execute(_FIRST, claim).one_or_none()
        if first is None:
            continue  # Pruned between the two statements: the key is free again.
        if first.request_hash != claim["request_hash"]:
            raise ApiError("repeat_key_reused")
        return _FirstAnswer(first.status_code, first.body)


def _store(db: Session, row: int, response: Response) -> None:
    body = bytes(response.body).decode()
    db.execute(_STORE, {"id": row, "status_code": response.status_code, "body": body or None})
