"""The held list: which of the households due to be trimmed the server has (PA-25)."""

import uuid

from pydantic import BaseModel, Field
from sqlalchemy import text

from app.core import audit
from app.core.actor import SYSTEM, acting_as
from app.modules.sync.checkin.part import CheckIn, Part
from app.modules.sync.checkin.report import ShownReceipt
from app.modules.sync.receipts import HeldRecord, Receipt

_STORED = text("""
    SELECT record_id, rev, payload_hash FROM submission WHERE record_id = ANY(:record_ids)
""")
# Many phones can find the same loss in one moment: whoever holds the row is changing it. And the
# loss may be told while they look, by a new epoch, after which nothing would take the pause back.
_PAUSE_MARKERS = text("""
    UPDATE config SET value = 'true', updated_at = now(), updated_by = 'checkin'
    WHERE key = (
        SELECT key FROM config WHERE key = 'markers_paused' AND value = 'false'
        FOR UPDATE SKIP LOCKED
    ) AND (SELECT epoch FROM ledger_head WHERE id = 1) = :epoch
    RETURNING key
""")


class HeldRecordAnswer(BaseModel):
    record_id: uuid.UUID
    payload_hash: str


class SignedHeldList(BaseModel):
    """Signed as data/reference/receipt/README.md says."""

    server_time: str = Field(description="That of this answer")
    records: list[HeldRecordAnswer] = Field(description="In the order of the signed text")
    key_id: str
    signature: str = Field(description="Ed25519, in base64")


class Held(BaseModel):
    held: SignedHeldList | None = Field(
        default=None,
        description="Whenever `trim_due` named a household. What is due and not in it, the server "
        "does not have: the phone sends it again",
    )


def _settle(check_in: CheckIn) -> Held:
    due = check_in.report.trim_due[: check_in.config.integer("checkin.trim_cap")]
    if not due:
        return Held()
    rows = check_in.db.execute(_STORED, {"record_ids": [one.record_id for one in due]})
    stored = {(row.record_id, row.rev, row.payload_hash) for row in rows}
    held, lost = set(), []
    for one in due:
        if (one.record_id, one.rev, one.payload_hash) in stored:
            held.add(HeldRecord(one.record_id, one.payload_hash))
        else:
            lost.append(one)
    if lost:
        _pause_markers(check_in, lost)
    signed = check_in.signer.held(server_time=check_in.ledger.now, records=held)
    return Held(
        held=SignedHeldList(
            server_time=check_in.ledger.server_time,
            records=[
                HeldRecordAnswer(record_id=one.record_id, payload_hash=one.payload_hash)
                for one in signed.records
            ],
            key_id=signed.key_id,
            signature=signed.signature,
        )
    )


def _pause_markers(check_in: CheckIn, lost: list[ShownReceipt]) -> None:
    """The server signed for one of these in this epoch: it lost entries, and nobody told it.

    Until the epoch is raised no marker is published. One phone's word would be too little for
    that, so only a receipt that this server signed counts.
    """
    epoch = check_in.ledger.head.epoch
    shown = (Receipt(**one.model_dump()) for one in lost if one.ledger_epoch == epoch)
    proof = next((receipt for receipt in shown if check_in.signer.gave(receipt)), None)
    if proof is None:
        return
    if check_in.db.execute(_PAUSE_MARKERS, {"epoch": epoch}).one_or_none() is None:
        return
    with acting_as(SYSTEM):
        audit.write(
            check_in.db,
            "ledger.behind_phone",
            subject=("household", proof.record_id),
            detail={"ledger_no": proof.ledger_no, "ledger_epoch": proof.ledger_epoch},
        )


PART = Part(Held, _settle, on_credential=True)
