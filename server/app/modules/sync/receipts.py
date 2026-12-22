"""The receipt: what the server signs to say that it holds a record.

What is signed is written down in ``data/reference/receipt/README.md``, with vectors that the phone
checks too.
"""

import base64
import uuid
from dataclasses import dataclass
from datetime import datetime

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
