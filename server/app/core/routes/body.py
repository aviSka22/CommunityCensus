"""The body of a write: read up to the limit of its route (``largest_body``), plain or in gzip."""

import asyncio
import zlib
from typing import Any

from fastapi import Request
from fastapi.concurrency import run_in_threadpool
from starlette.requests import ClientDisconnect

from app.core.errors import ApiError, ErrorField

_ENCODING = "Content-Encoding"
_GZIP = zlib.MAX_WBITS | 16
# Twice as long as a phone waits for its answer (sync-protocol section 6). The caller was looked at
# before the body, and is not to be taken for the same much later.
_LONGEST_READ_SECONDS = 60
_TRY_AGAIN_SECONDS = 30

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


async def read(request: Request, largest: int) -> bytes:
    """The body as it was sent. One with more bytes than this is refused, and never held."""
    if _encoding(request) not in {"identity", "gzip"}:
        raise _malformed(f"header.{_ENCODING}")
    body = bytearray()
    try:
        async with asyncio.timeout(_LONGEST_READ_SECONDS):
            async for part in request.stream():
                body += part
                if len(body) > largest:
                    raise ApiError("too_large")
    except ClientDisconnect:
        # Daily business on a village network, and no failure of the server. Nobody hears this.
        raise _malformed("body") from None
    except TimeoutError:
        raise ApiError("try_later", retry_after_seconds=_TRY_AGAIN_SECONDS) from None
    return bytes(body)


async def opened(request: Request, body: bytes, largest: int) -> Request:
    """The same request with its body unpacked, which is refused when it is larger than this."""
    if _encoding(request) == "gzip":
        body = await run_in_threadpool(_gunzip, body, largest)
    return _Opened(request, body)


def _encoding(request: Request) -> str:
    return request.headers.get(_ENCODING, "identity").lower()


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
