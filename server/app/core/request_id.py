"""The ID of the request being answered. The server makes it; one sent by a client is ignored."""

import uuid
from contextvars import ContextVar

_request_id: ContextVar[str | None] = ContextVar("request_id", default=None)


def start_request() -> str:
    """Give the current request a new ID."""
    request_id = uuid.uuid4().hex
    _request_id.set(request_id)
    return request_id


def current_request_id() -> str:
    """The ID of the current request, or an empty text outside one."""
    return _request_id.get() or ""
