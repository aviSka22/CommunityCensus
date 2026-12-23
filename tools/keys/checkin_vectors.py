"""The signed parts of a check-in's answer: the secured marker, a resend instruction, the held list.

The server's own signer makes them. The wrong ones are changed after signing, signed for something
else, or true but not for this phone as it stands.
"""

import uuid
from collections.abc import Callable, Iterable, Iterator
from dataclasses import asdict
from datetime import datetime, timedelta
from typing import Any, NamedTuple

from app.core.instants import as_utc_text
from app.modules.sync.receipts import (
    HeldRecord,
    ReceiptSigner,
    held_text,
    resend_text,
    secured_text,
)
from tools.keys.published import CURRENT, SPARE, UNKNOWN, PublishedKey
from tools.keys.vector_parts import AT, a_hash, an_id, bytes_changed, public

type Fields = dict[str, Any]


class Vector(NamedTuple):
    name: str
    shows: str
    answer: Fields
    # The first field at which a phone must stop, or None when it takes the part.
    fails: str | None = None


_WHOLE_SECOND = AT.replace(microsecond=0)
_LATER = AT + timedelta(microseconds=1)
_ANOTHER_KIND = "The signature is good, but it was given for another kind of text"

# The phone as it stands when the answer comes.
_EPOCH = 2
_SECURED_UP_TO = 1042
_DUE = sorted(
    (HeldRecord(an_id(f"due {number}"), a_hash(f"due {number}")) for number in range(3)),
    key=lambda one: str(one.record_id),
)


def _secured(
    *,
    by: PublishedKey = CURRENT,
    secured_up_to: int = 2000,
    ledger_epoch: int = _EPOCH,
    source: str = "offsite",
    published_at: datetime = AT,
) -> Fields:
    marker = ReceiptSigner(by.setting()).secured(
        secured_up_to=secured_up_to,
        ledger_epoch=ledger_epoch,
        source=source,
        published_at=published_at,
    )
    return asdict(marker) | {"published_at": as_utc_text(marker.published_at)}


def _resend(
    *,
    by: PublishedKey = CURRENT,
    ledger_epoch: int = _EPOCH + 1,
    floor: int = 700,
    issued_at: datetime = AT,
) -> Fields:
    instruction = ReceiptSigner(by.setting()).resend(
        ledger_epoch=ledger_epoch, floor=floor, issued_at=issued_at
    )
    return asdict(instruction) | {"issued_at": as_utc_text(instruction.issued_at)}


def _held(
    *,
    by: PublishedKey = CURRENT,
    records: Iterable[HeldRecord] = _DUE,
    server_time: datetime = AT,
) -> Fields:
    held = ReceiptSigner(by.setting()).held(server_time=server_time, records=records)
    return {
        "server_time": as_utc_text(held.server_time),
        "records": _as_listed(held.records),
        "key_id": held.key_id,
        "signature": held.signature,
    }


def _as_listed(records: Iterable[HeldRecord]) -> list[dict[str, str]]:
    return [{"record_id": str(one.record_id), "payload_hash": one.payload_hash} for one in records]


def _signed_wrongly(good: Fields, make: Callable[..., Fields]) -> Iterator[Vector]:
    """What no phone takes, whatever the part says."""
    yield Vector(
        "unsigned", "Nothing stands for a signature", good | {"signature": ""}, "signature"
    )
    yield Vector(
        "unknown-key", "Signed with a key that the app does not know", make(by=UNKNOWN), "key_id"
    )
    yield Vector(
        "unknown-key-under-a-known-name",
        "The same, with the key ID of the key that the app knows",
        make(by=UNKNOWN) | {"key_id": good["key_id"]},
        "signature",
    )
    yield Vector(
        "one-bit-changed",
        "One bit of the signature was changed",
        good | {"signature": bytes_changed(good["signature"])},
        "signature",
    )


def _changed(good: Fields, changes: Fields) -> Iterator[Vector]:
    for field, changed in changes.items():
        yield Vector(
            f"changed-{field.replace('_', '-')}",
            "One field was changed after signing",
            good | {field: changed},
            "signature",
        )


def _markers() -> Iterator[Vector]:
    good = _secured()
    yield Vector("higher-number", "The next marker of the phone's epoch", good)
    yield Vector(
        "same-number",
        "The marker that the phone has already: it is taken, and changes nothing",
        _secured(secured_up_to=_SECURED_UP_TO),
    )
    yield Vector(
        "whole-second",
        "A time without a fraction keeps its six decimals",
        _secured(published_at=_WHOLE_SECOND),
    )
    yield Vector("spare-key", "Signed with the spare: its key ID says so", _secured(by=SPARE))
    yield from _signed_wrongly(good, _secured)
    yield from _changed(
        good,
        {"secured_up_to": 2001, "ledger_epoch": _EPOCH + 1, "published_at": as_utc_text(_LATER)},
    )
    yield Vector(
        "stand-in-called-offsite",
        "A stand-in marker whose source was changed after signing",
        _secured(source="standin") | {"source": "offsite"},
        "signature",
    )
    yield Vector(
        "signature-of-another-kind",
        _ANOTHER_KIND,
        good | {"signature": _resend()["signature"]},
        "signature",
    )
    yield Vector(
        "old-epoch",
        "A true marker from before the last restore",
        _secured(ledger_epoch=_EPOCH - 1),
        "ledger_epoch",
    )
    yield Vector(
        "later-epoch",
        "Only a resend instruction takes a phone to the next epoch",
        _secured(ledger_epoch=_EPOCH + 1),
        "ledger_epoch",
    )
    yield Vector(
        "lower-number",
        "A true marker, but an older one: the number never goes down",
        _secured(secured_up_to=_SECURED_UP_TO - 1),
        "secured_up_to",
    )
    yield Vector(
        "stand-in",
        "A stand-in for a copy that does not exist: no phone of a member takes it",
        _secured(source="standin"),
        "source",
    )


def _instructions() -> Iterator[Vector]:
    good = _resend()
    yield Vector("next-epoch", "The epoch after the phone's", good)
    yield Vector(
        "nothing-was-left",
        "A restore to before the first entry has the floor 0: everything goes again",
        _resend(floor=0),
    )
    yield Vector(
        "whole-second",
        "A time without a fraction keeps its six decimals",
        _resend(issued_at=_WHOLE_SECOND),
    )
    yield Vector("spare-key", "Signed with the spare: its key ID says so", _resend(by=SPARE))
    yield from _signed_wrongly(good, _resend)
    yield from _changed(
        good, {"ledger_epoch": _EPOCH + 2, "floor": 701, "issued_at": as_utc_text(_LATER)}
    )
    yield Vector(
        "signature-of-another-kind",
        _ANOTHER_KIND,
        good | {"signature": _secured()["signature"]},
        "signature",
    )
    yield Vector(
        "epoch-left-out",
        "A true instruction, but the one before it is missing, and with it its floor",
        _resend(ledger_epoch=_EPOCH + 2),
        "ledger_epoch",
    )
    yield Vector(
        "epoch-of-the-phone",
        "A true instruction that the phone has applied already",
        _resend(ledger_epoch=_EPOCH),
        "ledger_epoch",
    )


def _lists() -> Iterator[Vector]:
    good = _held()
    first, second, third = _DUE
    yield Vector("all-are-held", "Every record that is due", good)
    yield Vector(
        "one-is-missing", "The server does not hold the second", _held(records=(first, third))
    )
    yield Vector("none-is-held", "A list of none is signed like any other", _held(records=()))
    yield Vector(
        "held-in-another-revision",
        "A true list, but of other bytes than the phone has for the second",
        _held(records=(first, HeldRecord(second.record_id, a_hash("other bytes")), third)),
    )
    yield Vector("spare-key", "Signed with the spare: its key ID says so", _held(by=SPARE))
    yield from _signed_wrongly(good, _held)
    yield from _changed(
        good,
        {
            "server_time": as_utc_text(_LATER),
            "records": _as_listed((first, second, HeldRecord(third.record_id, a_hash("other")))),
        },
    )
    yield Vector(
        "one-added",
        "The signed list has two records, and a third was written into it",
        _held(records=(first, second)) | {"records": _as_listed(_DUE)},
        "signature",
    )
    yield Vector(
        "one-taken-out",
        "The signed list has three records, and one was taken out",
        good | {"records": _as_listed((first, third))},
        "signature",
    )
    yield Vector(
        "another-order",
        "The records stand in another order than the signed one",
        good | {"records": _as_listed((second, first, third))},
        "signature",
    )
    yield Vector(
        "signature-of-another-kind",
        _ANOTHER_KIND,
        good | {"signature": _secured()["signature"]},
        "signature",
    )
    yield Vector(
        "of-another-answer",
        "A true list, but not of this answer, whose server_time is another",
        _held(server_time=AT - timedelta(days=1)),
        "server_time",
    )


def _confirmed(answer: Fields) -> list[str]:
    """The due records that the list names with the very bytes that the phone has."""
    listed = [(one["record_id"], one["payload_hash"]) for one in answer["records"]]
    return [str(one.record_id) for one in _DUE if (str(one.record_id), one.payload_hash) in listed]


def _secured_text(answer: Fields) -> str:
    return secured_text(
        secured_up_to=answer["secured_up_to"],
        ledger_epoch=answer["ledger_epoch"],
        source=answer["source"],
        published_at=datetime.fromisoformat(answer["published_at"]),
        key_id=answer["key_id"],
    )


def _resend_text(answer: Fields) -> str:
    return resend_text(
        ledger_epoch=answer["ledger_epoch"],
        floor=answer["floor"],
        issued_at=datetime.fromisoformat(answer["issued_at"]),
        key_id=answer["key_id"],
    )


def _held_text(answer: Fields) -> str:
    return held_text(
        server_time=datetime.fromisoformat(answer["server_time"]),
        records=[
            HeldRecord(uuid.UUID(one["record_id"]), one["payload_hash"])
            for one in answer["records"]
        ],
        key_id=answer["key_id"],
    )


def _written(vector: Vector, text_of: Callable[[Fields], str]) -> Fields:
    return {
        "name": vector.name,
        "shows": vector.shows,
        "answer": vector.answer,
        "signed_text": text_of(vector.answer),
        "fails": vector.fails,
    }


def checkin_vectors() -> Fields:
    """What ``checkin-vectors.json`` holds."""
    return {
        "trusted_keys": [public(CURRENT), public(SPARE)],
        "secured": {
            "phone_holds": {
                "ledger_epoch": _EPOCH, "secured_up_to": _SECURED_UP_TO, "accepts_standin": False,
            },
            "vectors": [_written(one, _secured_text) for one in _markers()],
        },
        "resend": {
            "phone_holds": {"ledger_epoch": _EPOCH},
            "vectors": [_written(one, _resend_text) for one in _instructions()],
        },
        "held": {
            "phone_holds": {"server_time": as_utc_text(AT), "due": _as_listed(_DUE)},
            "vectors": [
                _written(one, _held_text)
                | {"confirms": _confirmed(one.answer) if one.fails is None else []}
                for one in _lists()
            ],
        },
    }  # fmt: skip
