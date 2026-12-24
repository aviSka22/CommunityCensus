"""The resend instructions: which restores the phone has not heard of, and what each one left."""

from pydantic import BaseModel, Field
from sqlalchemy import text

from app.core.instants import as_utc_text
from app.modules.sync.checkin.part import CheckIn, Part

_SINCE = text("""
    SELECT ledger_epoch, floor, issued_at, key_id, signature
    FROM resend_instruction WHERE ledger_epoch > :epoch ORDER BY ledger_epoch
""")


class SignedInstruction(BaseModel):
    """Signed as data/reference/receipt/README.md says."""

    ledger_epoch: int
    floor: int
    issued_at: str = Field(description="As it stands in the signed text, with six decimals")
    key_id: str
    signature: str = Field(description="Ed25519, in base64")


class Resend(BaseModel):
    resend: list[SignedInstruction] = Field(
        description="Every one whose epoch is above the phone's, the oldest first"
    )


def _settle(check_in: CheckIn) -> Resend:
    phones_epoch = check_in.report.markers.ledger_epoch
    if phones_epoch >= check_in.ledger.head.epoch:
        return Resend(resend=[])
    return Resend(
        resend=[
            SignedInstruction(
                ledger_epoch=row.ledger_epoch,
                floor=row.floor,
                issued_at=as_utc_text(row.issued_at),
                key_id=row.key_id,
                signature=row.signature,
            )
            for row in check_in.db.execute(_SINCE, {"epoch": phones_epoch})
        ]
    )


PART = Part(Resend, _settle, on_credential=True)
