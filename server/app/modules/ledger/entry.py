"""One ledger entry and the fixed text its hash is taken over."""

import hashlib
import uuid
from dataclasses import dataclass
from datetime import datetime

from app.core.actor import ActorType
from app.core.instants import as_utc_text


@dataclass(frozen=True, slots=True)
class LedgerEntry:
    """The stored fields, without the entry's own hash."""

    ledger_no: int
    epoch: int
    event_type: str
    subject_id: uuid.UUID | None
    content_hash: str
    previous_hash: str
    actor_type: ActorType
    actor_id: uuid.UUID | None
    at: datetime

    def entry_hash(self) -> str:
        """This text never changes: every entry ever written is checked against it."""
        lines = (
            "ledger-entry-v1",
            str(self.ledger_no),
            str(self.epoch),
            self.event_type,
            "" if self.subject_id is None else str(self.subject_id),
            self.content_hash,
            self.previous_hash,
            self.actor_type,
            "" if self.actor_id is None else str(self.actor_id),
            as_utc_text(self.at),
        )
        return hashlib.sha256("\n".join(lines).encode()).hexdigest()
