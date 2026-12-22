"""The body of a route that sets a limit to it (``largest_body``). It may come in gzip."""

import zlib
from typing import Any

from fastapi import Request
from fastapi.concurrency import run_in_threadpool
from starlette.requests import ClientDisconnect

from app.core.errors import ApiError, ErrorField

_ENCODING = "Content-Encoding"
_GZIP = zlib.MAX_WBITS | 16

ENCODING_PARAMETER: dict[str, Any] = {
    "name": _ENCODING,
    "in": "header",
    "required": False,
    "description": "Sent when the body is compressed.",
    "schema": {"type": "string", "enum": ["gzip"]},
}


class _Opened(Request):
    """The same request, with the body that the handler is to read."""

    def __init__(self, request: Request, body: bytes) -> None:
        super().__init__(request.scope, request.receive)
        self._body = body


async def opened(request: Request, largest: int) -> Request:
    """Refuses a body with more bytes than this, as sent or once opened, and never holds more."""
    encoding = request.headers.get(_ENCODING, "identity").lower()
    if encoding not in {"identity", "gzip"}:
        raise _malformed(f"header.{_ENCODING}")
    body = await _read(request, largest)
    if encoding == "gzip":
        body = await run_in_threadpool(_gunzip, body, largest)
    return _Opened(request, body)


async def _read(request: Request, largest: int) -> bytes:
    body = bytearray()
    try:
        async for part in request.stream():
            body += part
            if len(body) > largest:
                raise ApiError("too_large")
    except ClientDisconnect:
        # Daily business on a village network, and no failure of the server. Nobody hears this.
        raise _malformed("body") from None
    return bytes(body)


def _gunzip(body: bytes, largest: int) -> bytes:
    opener = zlib.decompressobj(_GZIP)
    try:
        content = opener.decompress(body, largest + 1)
    except zlib.error:
        raise _malformed("body") from None
    if len(content) > largest:
        raise ApiError("too_large")
    if not opener.eof or opener.unused_data:
        raise _malformed("body")
    return content


def _malformed(path: str) -> ApiError:
    return ApiError("invalid_request", fields=[ErrorField(path=path, reason="malformed")])
