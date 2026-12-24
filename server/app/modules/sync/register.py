"""What other modules ask of the register. Its tables are written by the projector alone."""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import text
from sqlalchemy.orm import Session

# A held one is not counted yet, but it is there. The others were taken out.
_EARLIEST = text("""
    SELECT taluk_id, collected_at FROM household
    WHERE mobile = :mobile AND status IN ('active', 'held')
    ORDER BY collected_at, id LIMIT 1
""")


@dataclass(frozen=True, slots=True)
class Collected:
    """Where and when a household was collected, and nothing that says which one it is."""

    taluk_id: uuid.UUID
    collected_at: datetime


def earliest_with(db: Session, mobile: str) -> Collected | None:
    """The first household with this mobile number that counts, or is held."""
    row = db.execute(_EARLIEST, {"mobile": mobile}).one_or_none()
    return None if row is None else Collected(*row)
