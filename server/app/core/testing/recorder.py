"""Keeps every request that an app sends, so that later servers can be asked the same again.

It is on only where ``REQUEST_RECORDER_DIR`` names a folder, and never on live. Each request goes
into a file of its own with the answer it got, and ``tools/fixtures/replay`` sends it again to the
server of today: whatever an app in the field once sent is answered as it was then.

No token, no upload credential, no one-time code and nothing of a step-up confirmation is kept.
What is kept of the headers stands in a list, so an unknown header is left out. Of the key that
names a repeated request its beginning is kept: it tells which requests had the same one, and the
secret scan takes a whole one for a secret.
"""

import gzip
import json
import zlib
from pathlib import Path

from starlette.concurrency import run_in_threadpool
from starlette.datastructures import Headers
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.logging.redaction import HIDDEN, hide_tokens
from app.core.routes import NOBODY, Caller

# Only the app says its version. The checks of the package and the tools do not.
_OF_THE_APP = "x-app-version"
_REPEAT_KEY = "idempotency-key"
_REST_OF_IT = "-0000-4000-8000-000000000000"
_KEPT_HEADERS = (
    _OF_THE_APP,
    "x-app-build",
    "x-platform",
    "x-os-version",
    "x-install-id",
    _REPEAT_KEY,
    "content-encoding",  # the body is kept unpacked, and packed again to be sent
)
# Of these only which one came is kept, never what it held.
_ASKED_WITH = {
    "session": "authorization",
    "credential": "x-upload-credential",
    "proof": "x-step-up-proof",
}
_SECRETS = frozenset({"access_token", "refresh_token", "upload_credential", "secret", "nonce"})
# In an answer the field "code" names an error. In a request it is a one-time code.
_SECRETS_OF_A_REQUEST = _SECRETS | {"code"}


class RequestRecorder:
    """Pure ASGI, inside the outermost layer."""

    def __init__(self, app: ASGIApp, folder: Path) -> None:
        self._app = app
        self._folder = folder
        folder.mkdir(parents=True, exist_ok=True)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or _OF_THE_APP not in Headers(scope=scope):
            await self._app(scope, receive, send)
            return

        body = await _whole_body(receive)
        if body is None:
            return  # The phone went away before it had sent all of it.
        given = False
        status = 0
        answer = bytearray()

        async def receive_again() -> Message:
            nonlocal given
            if given:
                return await receive()
            given = True
            return {"type": "http.request", "body": body, "more_body": False}

        async def send_and_keep(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            else:
                answer.extend(message.get("body", b""))
                if not message.get("more_body", False):
                    # Before the last byte leaves, so that whoever has the answer finds the file.
                    await run_in_threadpool(self._keep, scope, body, status, bytes(answer))
            await send(message)

        await self._app(scope, receive_again, send_and_keep)

    def _keep(self, scope: Scope, body: bytes, status: int, answer: bytes) -> None:
        headers = Headers(scope=scope)
        caller: Caller = scope.get("state", {}).get("caller", NOBODY)
        try:
            if headers.get("content-encoding") == "gzip":
                body = gzip.decompress(body)
            asked, answered = json.loads(body or b"null"), json.loads(answer or b"null")
        except (ValueError, OSError, EOFError, zlib.error):
            return  # No app sends such a thing, and no secret could be found in it.
        kept_headers = {name: headers[name] for name in _KEPT_HEADERS if name in headers}
        if _REPEAT_KEY in kept_headers:
            kept_headers[_REPEAT_KEY] = kept_headers[_REPEAT_KEY][:8] + _REST_OF_IT
        query = scope["query_string"].decode()
        kept = {
            "method": scope["method"],
            "path": hide_tokens(f"{scope['path']}?{query}" if query else scope["path"]),
            "headers": kept_headers,
            "asked_with": [kind for kind, header in _ASKED_WITH.items() if header in headers],
            "caller": None
            if caller.member_id is None
            else {"member_id": str(caller.member_id), "device_id": str(caller.device_id)},
            "body": _without(_SECRETS_OF_A_REQUEST, asked),
            "answer": {"status": status, "body": _without(_SECRETS, answered)},
        }
        self._write(json.dumps(kept, ensure_ascii=False, indent=1) + "\n")

    def _write(self, text: str) -> None:
        """Into the next number. Another process of the server may take it first."""
        number = sum(1 for _ in self._folder.iterdir())
        while True:
            number += 1
            try:
                with (self._folder / f"{number:04}.json").open("x", encoding="utf-8") as file:
                    file.write(text)
            except FileExistsError:
                continue
            return


async def _whole_body(receive: Receive) -> bytes | None:
    body = bytearray()
    while True:
        message = await receive()
        if message["type"] == "http.disconnect":
            return None
        body += message.get("body", b"")
        if not message.get("more_body", False):
            return bytes(body)


def _without(secret_fields: frozenset[str], value: object) -> object:
    if isinstance(value, dict):
        return {
            name: HIDDEN
            if name in secret_fields and inner is not None
            else _without(secret_fields, inner)
            for name, inner in value.items()
        }
    if isinstance(value, list):
        return [_without(secret_fields, inner) for inner in value]
    return hide_tokens(value) if isinstance(value, str) else value
