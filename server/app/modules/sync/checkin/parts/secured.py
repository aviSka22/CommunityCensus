"""The secured marker: up to where the ledger is in a copy that was read back."""

from typing import Literal

from pydantic import BaseModel, Field
from sqlalchemy import text

from app.core.instants import as_utc_text
from app.modules.sync.checkin.part import CheckIn, Part
from app.modules.sync.restore_checks import copies_are_in_doubt

# Of the ledger's own epoch, whatever the phone's is: by the resend instructions in the same answer
# the phone comes to that epoch, and begins there without a marker. None during a pause: then the
# numbers of this epoch may stand for other records than the marker meant.
_NEWEST = text("""
    SELECT ledger_epoch, secured_up_to, source, published_at, key_id, signature
    FROM secured_marker
    WHERE ledger_epoch = :epoch AND secured_up_to > :known
      AND EXISTS (SELECT FROM config WHERE key = 'markers_paused' AND value = 'false')
    ORDER BY secured_up_to DESC, source LIMIT 1
""")


class SignedMarker(BaseModel):
    """Signed as data/reference/receipt/README.md says."""

    ledger_epoch: int
    secured_up_to: int
    source: Literal["offsite", "standin"]
    published_at: str = Field(description="As it stands in the signed text, with six decimals")
    key_id: str
    signature: str = Field(description="Ed25519, in base64")


class Secured(BaseModel):
    secured: SignedMarker | None = Field(
        default=None, description="Only when it is newer than the phone's"
    )


def _settle(check_in: CheckIn) -> Secured:
    epoch, known = check_in.ledger.head.epoch, check_in.report.markers
    marker = check_in.db.execute(
        _NEWEST,
        {"epoch": epoch, "known": known.secured_up_to if known.ledger_epoch == epoch else -1},
    ).one_or_none()
    if marker is None or copies_are_in_doubt(check_in.db):
        return Secured()
    return Secured(
        secured=SignedMarker(
            ledger_epoch=marker.ledger_epoch,
            secured_up_to=marker.secured_up_to,
            source=marker.source,
            published_at=as_utc_text(marker.published_at),
            key_id=marker.key_id,
            signature=marker.signature,
        )
    )


PART = Part(Secured, _settle, on_credential=True)
