"""The receipts by which the server and the phone check that they mean the same.

The server's own signer makes them. The wrong ones are changed after signing, or signed for
something else.
"""

import base64
import hashlib
import json
import uuid
from collections.abc import Iterator
from dataclasses import asdict
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import NamedTuple

from app.core.instants import as_utc_text
from app.core.receipt_key import key_id_of, public_half, receipt_key
from app.modules.sync.receipts import ReceiptSigner, signed_text
from tools.keys.published import CURRENT, PUBLISHED_KEYS, SPARE, UNKNOWN, PublishedKey

FOLDER = Path(__file__).resolve().parents[2] / "data/reference/receipt"
_AT = datetime(2027, 3, 8, 5, 46, 9, 120_457, tzinfo=UTC)

type Fields = dict[str, str | int]


class Vector(NamedTuple):
    name: str
    shows: str
    receipt: Fields
    # The first field at which a phone must stop, or None for a good receipt.
    fails: str | None = None


def _id(name: str) -> uuid.UUID:
    return uuid.uuid5(uuid.NAMESPACE_OID, f"receipt:{name}")


def _hash(name: str) -> str:
    return hashlib.sha256(f"receipt:{name}".encode()).hexdigest()


_RECORD = _id("record")
_REVISIONS = {rev: _hash(f"revision {rev}") for rev in (1, 2, 3)}


def _signed(
    *,
    by: PublishedKey = CURRENT,
    record_id: uuid.UUID = _RECORD,
    rev: int = 1,
    payload_hash: str | None = None,
    ledger_no: int = 1042,
    ledger_epoch: int = 1,
    server_time: datetime = _AT,
) -> Fields:
    """The receipt as it stands in an answer."""
    receipt = ReceiptSigner(by.setting()).receipt(
        record_id=record_id,
        rev=rev,
        payload_hash=payload_hash or _REVISIONS[rev],
        ledger_no=ledger_no,
        ledger_epoch=ledger_epoch,
        server_time=server_time,
    )
    return {
        **asdict(receipt),
        "record_id": str(receipt.record_id),
        "server_time": as_utc_text(receipt.server_time),
    }


def _bytes_changed(signature: str, *, length: int = 64) -> str:
    """The last byte of a signature turned round, or the signature cut short."""
    signed = base64.b64decode(signature)
    changed = signed[:-1] + bytes([signed[-1] ^ 1]) if length == len(signed) else signed[:length]
    return base64.b64encode(changed).decode("ascii")


def vectors() -> Iterator[Vector]:
    good = _signed()
    signature = str(good["signature"])
    yield Vector("first-revision", "The receipt of the first revision", good)
    yield Vector(
        "last-revision",
        "The receipt of a later revision, with a higher number",
        _signed(rev=3, ledger_no=700_001),
    )
    yield Vector(
        "whole-second",
        "A time without a fraction keeps its six decimals",
        _signed(rev=2, server_time=_AT.replace(microsecond=0)),
    )
    yield Vector(
        "later-epoch", "The number of the epoch is in the text", _signed(rev=2, ledger_epoch=2)
    )
    yield Vector("spare-key", "Signed with the spare: its key ID says so", _signed(by=SPARE, rev=2))
    yield Vector(
        "another-record",
        "A true receipt, but of another household",
        _signed(record_id=_id("another record")),
        fails="record_id",
    )
    yield Vector(
        "another-hash",
        "A true receipt, but for bytes that this phone never had",
        _signed(payload_hash=_hash("other bytes")),
        fails="payload_hash",
    )
    yield Vector(
        "another-revision",
        "The hash of revision 1 under the number of revision 2",
        _signed(rev=2, payload_hash=_REVISIONS[1]),
        fails="rev",
    )
    yield Vector(
        "unknown-key",
        "Signed with a key that the app does not know",
        _signed(by=UNKNOWN),
        fails="key_id",
    )
    yield Vector(
        "unknown-key-under-a-known-name",
        "The same, with the key ID of the key that the app knows",
        {**_signed(by=UNKNOWN), "key_id": good["key_id"]},
        fails="signature",
    )
    yield Vector(
        "spare-under-the-current-name",
        "Signed with the spare, with the key ID of the current key",
        {**_signed(by=SPARE), "key_id": good["key_id"]},
        fails="signature",
    )
    for field, changed in (
        ("ledger_no", 1043),
        ("ledger_epoch", 2),
        ("server_time", as_utc_text(_AT + timedelta(microseconds=1))),
    ):
        yield Vector(
            f"changed-{field.replace('_', '-')}",
            "One field was changed after signing",
            {**good, field: changed},
            fails="signature",
        )
    yield Vector(
        "signature-of-another",
        "The signature of another receipt",
        {**good, "signature": _signed(rev=2)["signature"]},
        fails="signature",
    )
    yield Vector(
        "one-bit-changed",
        "One bit of the signature was changed",
        {**good, "signature": _bytes_changed(signature)},
        fails="signature",
    )
    yield Vector(
        "signature-cut-short",
        "63 bytes are no signature",
        {**good, "signature": _bytes_changed(signature, length=63)},
        fails="signature",
    )
    yield Vector("signature-empty", "Nor is nothing", {**good, "signature": ""}, fails="signature")


def _text_of(receipt: Fields) -> str:
    """What the phone puts together from the fields of the receipt itself, right or wrong."""
    return signed_text(
        record_id=uuid.UUID(str(receipt["record_id"])),
        rev=int(receipt["rev"]),
        payload_hash=str(receipt["payload_hash"]),
        ledger_no=int(receipt["ledger_no"]),
        ledger_epoch=int(receipt["ledger_epoch"]),
        server_time=datetime.fromisoformat(str(receipt["server_time"])),
        key_id=str(receipt["key_id"]),
    )


def _public(key: PublishedKey) -> dict[str, str]:
    public = public_half(receipt_key(key.setting()))
    return {
        "key_id": key_id_of(public),
        "public_key": base64.b64encode(public).decode("ascii"),
    }


def _as_file(content: object) -> str:
    return json.dumps(content, ensure_ascii=False, indent=2) + "\n"


def files() -> dict[str, str]:
    """The two files of the folder, by name."""
    return {
        "test-public-keys.json": _as_file(
            [{**_public(key), "from": key.source} for key in PUBLISHED_KEYS]
        ),
        "vectors.json": _as_file(
            {
                "trusted_keys": [_public(CURRENT), _public(SPARE)],
                "phone_holds": {
                    "record_id": str(_RECORD),
                    "revisions": [
                        {"rev": rev, "payload_hash": held} for rev, held in _REVISIONS.items()
                    ],
                },
                "vectors": [
                    {
                        "name": one.name,
                        "shows": one.shows,
                        "receipt": one.receipt,
                        "signed_text": _text_of(one.receipt),
                        "fails": one.fails,
                    }
                    for one in vectors()
                ],
            }
        ),
    }


if __name__ == "__main__":
    for name, content in files().items():
        (FOLDER / name).write_text(content, "utf-8")
