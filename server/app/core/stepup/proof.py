"""The text under a step-up proof, and the proof itself (security.md section 3).

The phone puts the same two together. ``data/reference/step-up/`` holds examples that both are
tested with.
"""

import base64
import hashlib
import hmac


def proof_text(nonce: bytes, method: str, path: bytes, body: bytes) -> bytes:
    """Four lines with a line feed between them and none at the end.

    The path and the body are the very bytes that were sent. An object that is made into text a
    second time can come out with other spaces or in another order.
    """
    return b"\n".join(
        (
            base64.b64encode(nonce),
            method.encode(),
            path,
            hashlib.sha256(body).hexdigest().encode(),
        )
    )


def proof_of(secret: bytes, text: bytes) -> bytes:
    """HMAC-SHA-256 of the text in base64, as it stands in the header."""
    return base64.b64encode(hmac.digest(secret, text, "sha256"))
