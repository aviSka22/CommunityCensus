"""What the server signs: the receipt of a record, and the three signed parts of a check-in.

Each text is written down in ``data/reference/receipt/README.md``, with vectors that the phone
checks too. None of them ever changes: phones check what they once got against the same words.
"""

import base64
import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from typing import NamedTuple

from cryptography.exceptions import InvalidSignature
from pydantic import SecretStr

from app.core.instants import as_utc_text
from app.core.receipt_key import key_id_of, public_half, receipt_key


@dataclass(frozen=True, slots=True)
class Receipt:
    record_id: uuid.UUID
    rev: int
    payload_hash: str
    ledger_no: int
    ledger_epoch: int
    server_time: datetime
    key_id: str
    signature: str


@dataclass(frozen=True, slots=True)
class SecuredMarker:
    """The ledger of this epoch is, up to this number, in an off-site copy that was read back."""

    secured_up_to: int
    ledger_epoch: int
    # offsite or standin.
    source: str
    published_at: datetime
    key_id: str
    signature: str


@dataclass(frozen=True, slots=True)
class ResendInstruction:
    """A restore began this epoch and left the entries up to the floor. The later ones go again."""

    ledger_epoch: int
    floor: int
    issued_at: datetime
    key_id: str
    signature: str


class HeldRecord(NamedTuple):
    record_id: uuid.UUID
    payload_hash: str


@dataclass(frozen=True, slots=True)
class HeldList:
    """Which of the records that a phone asked about the server holds, as it was at this time."""

    server_time: datetime
    # In the order of their IDs as texts.
    records: tuple[HeldRecord, ...]
    key_id: str
    signature: str


def signed_text(
    *,
    record_id: uuid.UUID,
    rev: int,
    payload_hash: str,
    ledger_no: int,
    ledger_epoch: int,
    server_time: datetime,
    key_id: str,
) -> str:
    """This text never changes: phones check every receipt ever given against it."""
    lines = (
        "census-receipt-v1",
        str(record_id),
        str(rev),
        payload_hash,
        str(ledger_no),
        str(ledger_epoch),
        as_utc_text(server_time),
        key_id,
    )
    return "\n".join(lines)


def secured_text(
    *, secured_up_to: int, ledger_epoch: int, source: str, published_at: datetime, key_id: str
) -> str:
    lines = (
        "census-secured-v1",
        str(secured_up_to),
        str(ledger_epoch),
        source,
        as_utc_text(published_at),
        key_id,
    )
    return "\n".join(lines)


def resend_text(*, ledger_epoch: int, floor: int, issued_at: datetime, key_id: str) -> str:
    lines = ("census-resend-v1", str(ledger_epoch), str(floor), as_utc_text(issued_at), key_id)
    return "\n".join(lines)


def held_text(*, server_time: datetime, records: Iterable[HeldRecord], key_id: str) -> str:
    """The records stand in the text in the order in which they are given."""
    lines = (
        "census-held-v1",
        as_utc_text(server_time),
        *(f"{record_id} {payload_hash}" for record_id, payload_hash in records),
        key_id,
    )
    return "\n".join(lines)


class ReceiptSigner:
    """Signs with the key of this environment. The key leaves it only as signatures."""

    def __init__(self, setting: SecretStr) -> None:
        self._key = receipt_key(setting)
        self.key_id = key_id_of(public_half(self._key))

    def sign_text(self, text: str) -> str:
        """In base64. The first line of a text says what kind it is, so no two can be confused."""
        return base64.b64encode(self._key.sign(text.encode("utf-8"))).decode("ascii")

    def receipt(
        self,
        *,
        record_id: uuid.UUID,
        rev: int,
        payload_hash: str,
        ledger_no: int,
        ledger_epoch: int,
        server_time: datetime,
    ) -> Receipt:
        text = signed_text(
            record_id=record_id,
            rev=rev,
            payload_hash=payload_hash,
            ledger_no=ledger_no,
            ledger_epoch=ledger_epoch,
            server_time=server_time,
            key_id=self.key_id,
        )
        return Receipt(
            record_id=record_id,
            rev=rev,
            payload_hash=payload_hash,
            ledger_no=ledger_no,
            ledger_epoch=ledger_epoch,
            server_time=server_time,
            key_id=self.key_id,
            signature=self.sign_text(text),
        )

    def secured(
        self, *, secured_up_to: int, ledger_epoch: int, source: str, published_at: datetime
    ) -> SecuredMarker:
        text = secured_text(
            secured_up_to=secured_up_to,
            ledger_epoch=ledger_epoch,
            source=source,
            published_at=published_at,
            key_id=self.key_id,
        )
        return SecuredMarker(
            secured_up_to, ledger_epoch, source, published_at, self.key_id, self.sign_text(text)
        )

    def resend(self, *, ledger_epoch: int, floor: int, issued_at: datetime) -> ResendInstruction:
        text = resend_text(
            ledger_epoch=ledger_epoch, floor=floor, issued_at=issued_at, key_id=self.key_id
        )
        return ResendInstruction(ledger_epoch, floor, issued_at, self.key_id, self.sign_text(text))

    def held(self, *, server_time: datetime, records: Iterable[HeldRecord]) -> HeldList:
        """A list of none is signed as well: only then does a phone know that all are missing."""
        ordered = tuple(sorted(records, key=lambda one: str(one.record_id)))
        text = held_text(server_time=server_time, records=ordered, key_id=self.key_id)
        return HeldList(server_time, ordered, self.key_id, self.sign_text(text))

    def signed(self, text: str, signature: str) -> bool:
        """Whether this very key signed this text."""
        try:
            given = base64.b64decode(signature, validate=True)
            self._key.public_key().verify(given, text.encode("utf-8"))
        except (InvalidSignature, ValueError):
            return False
        return True

    def gave(self, receipt: Receipt) -> bool:
        """Whether this very key signed this receipt. Without that it is only what a phone says."""
        text = signed_text(
            record_id=receipt.record_id,
            rev=receipt.rev,
            payload_hash=receipt.payload_hash,
            ledger_no=receipt.ledger_no,
            ledger_epoch=receipt.ledger_epoch,
            server_time=receipt.server_time,
            key_id=receipt.key_id,
        )
        return receipt.key_id == self.key_id and self.signed(text, receipt.signature)
