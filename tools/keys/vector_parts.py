"""What the receipts and the signed parts of a check-in in ``data/reference/receipt/`` share."""

import base64
import hashlib
import json
import uuid
from datetime import UTC, datetime
from pathlib import Path

from app.core.receipt_key import key_id_of, public_half, receipt_key
from tools.keys.published import PublishedKey

FOLDER = Path(__file__).resolve().parents[2] / "data/reference/receipt"
AT = datetime(2027, 3, 8, 5, 46, 9, 120_457, tzinfo=UTC)


def an_id(name: str) -> uuid.UUID:
    return uuid.uuid5(uuid.NAMESPACE_OID, f"receipt:{name}")


def a_hash(name: str) -> str:
    return hashlib.sha256(f"receipt:{name}".encode()).hexdigest()


def bytes_changed(signature: str, *, length: int = 64) -> str:
    """The last byte of a signature turned round, or the signature cut short."""
    signed = base64.b64decode(signature)
    changed = signed[:-1] + bytes([signed[-1] ^ 1]) if length == len(signed) else signed[:length]
    return base64.b64encode(changed).decode("ascii")


def public(key: PublishedKey) -> dict[str, str]:
    half = public_half(receipt_key(key.setting()))
    return {"key_id": key_id_of(half), "public_key": base64.b64encode(half).decode("ascii")}


def as_file(content: object) -> str:
    return json.dumps(content, ensure_ascii=False, indent=2) + "\n"
