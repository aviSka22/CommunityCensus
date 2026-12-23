"""The requests by which the server and the phone check that they make the same step-up proof.

The server's own functions make the proofs. What the phones here hold belongs to nobody: it is
the hash of a name.
"""

import base64
import hashlib
import json
import uuid
from collections.abc import Iterator
from pathlib import Path
from typing import NamedTuple

from app.core.stepup.proof import proof_of, proof_text
from tools.keys.vector_parts import as_file

FILE = Path(__file__).resolve().parents[2] / "data/reference/step-up/vectors.json"
# The last letter is Grantha, and lies outside the 16 bits that a string of JavaScript counts in.
_NOTE = "ಪರೀಕ್ಷೆ 𑌅"


class Asked(NamedTuple):
    """A request that needs a proof, and by name which phone answers which challenge."""

    name: str
    shows: str
    body: str = '{"kind":"synthetic","count":3}'
    method: str = "POST"
    path: str = "/v1/step-up/probe"
    challenge: str = "challenge"
    phone: str = "phone"


def requests() -> Iterator[Asked]:
    yield Asked("as-the-app-writes", "A body with no space outside a text")
    yield Asked("spaces", "The same object with spaces", '{"kind": "synthetic", "count": 3}')
    yield Asked("order", "The same object in another order", '{"count":3,"kind":"synthetic"}')
    yield Asked("line-feed", "The same with a line feed", '{"kind":"synthetic","count":3}\n')
    yield Asked("empty-object", "An empty object is a body of two bytes", "{}")
    yield Asked("no-body", "Without a body it is the hash of zero bytes", "")
    yield Asked(
        "kannada",
        "The hash is over UTF-8, where the last character of this note takes four bytes",
        json.dumps({"note": _NOTE}, ensure_ascii=False, separators=(",", ":")),
    )
    yield Asked(
        "escapes",
        "The same note written with escapes",
        json.dumps({"note": _NOTE}, separators=(",", ":")),
    )
    yield Asked("method", "The same request with another method", method="PUT")
    yield Asked("one-id", "An ID stands in the path", path=_path("one"))
    yield Asked("another-id", "The same request for another ID", path=_path("another"))
    yield Asked("next-challenge", "The same request once more", challenge="the next one")
    yield Asked("another-phone", "The same request of another phone", phone="another")


def _path(name: str) -> str:
    return f"/v1/synthetic/{uuid.uuid5(uuid.NAMESPACE_OID, f'step-up:{name}')}"


def _bytes(name: str) -> bytes:
    """32 bytes that look like chance and are the same every time."""
    return hashlib.sha256(f"step-up:{name}".encode()).digest()


def vector(asked: Asked) -> dict[str, str]:
    held, nonce = _bytes(asked.phone), _bytes(asked.challenge)
    text = proof_text(nonce, asked.method, asked.path.encode(), asked.body.encode())
    return {
        "name": asked.name,
        "shows": asked.shows,
        "phone_holds": base64.b64encode(held).decode(),
        "nonce": base64.b64encode(nonce).decode(),
        "method": asked.method,
        "path": asked.path,
        "body": asked.body,
        "text": text.decode(),
        "proof": proof_of(held, text).decode(),
    }


def content() -> str:
    """The whole file."""
    return as_file({"vectors": [vector(asked) for asked in requests()]})


if __name__ == "__main__":
    FILE.write_text(content(), "utf-8")
