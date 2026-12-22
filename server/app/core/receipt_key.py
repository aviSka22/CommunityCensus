"""The Ed25519 key that signs receipts: read from its setting, named, and told from a test key.

The settings look at it before the server starts; ``app/modules/sync/receipts.py`` signs with it.
"""

import base64
import hashlib
import json
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from pydantic import SecretStr

_SEED_BYTES = 32
_KEY_ID_LENGTH = 16
# At the same place beside server/ in the repository and in the image (ops/image/Dockerfile).
_TEST_PUBLIC_KEYS = (
    Path(__file__).resolve().parents[3] / "data/reference/receipt/test-public-keys.json"
)


def receipt_key(setting: SecretStr) -> Ed25519PrivateKey:
    """From ``RECEIPT_SIGNING_KEY``: base64 of the 32-byte seed. No error holds any of it."""
    try:
        seed = base64.b64decode(setting.get_secret_value(), validate=True)
    except ValueError:
        raise ValueError("not base64") from None
    if len(seed) != _SEED_BYTES:
        raise ValueError("not 32 bytes")
    return Ed25519PrivateKey.from_private_bytes(seed)


def public_half(key: Ed25519PrivateKey) -> bytes:
    return key.public_key().public_bytes_raw()


def key_id_of(public: bytes) -> str:
    """The name of a key in every receipt. This rule never changes: the phones keep to it too."""
    return hashlib.sha256(public).hexdigest()[:_KEY_ID_LENGTH]


def is_test_key(key: Ed25519PrivateKey) -> bool:
    """Whether its private half is published, so that anyone could sign with it."""
    published = json.loads(_TEST_PUBLIC_KEYS.read_text("utf-8"))
    public = base64.b64encode(public_half(key)).decode("ascii")
    return public in {known["public_key"] for known in published}
