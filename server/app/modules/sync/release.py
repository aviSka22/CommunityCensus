"""A held household enters the counts: the ledger event ``household.released`` (PA-34, PA-51)."""

import hashlib
import uuid
from collections.abc import Collection, Mapping, Sequence
from dataclasses import asdict, dataclass
from datetime import datetime
from typing import NamedTuple

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.actor import Actor
from app.core.instants import as_utc_text
from app.modules.ledger import append
from app.modules.sync.projector import let_in

RELEASED = "household.released"

_LOCK = text("""
    SELECT id, clock_timestamp() AS now FROM household
    WHERE id = ANY(:ids) AND status = 'held' AND hold_reason = ANY(:held_for)
    ORDER BY id FOR UPDATE
""")
_ADD_SOURCE = text("""
    INSERT INTO household_release
        (id, household_id, reason_code, released_by, device_id, released_at, ledger_no)
    VALUES
        (:id, :household_id, :reason_code, :released_by, :device_id, :released_at, :ledger_no)
""")
_REASONS = text("""
    SELECT ledger_no, reason_code FROM household_release WHERE ledger_no = ANY(:ledger_nos)
""")


@dataclass(frozen=True, slots=True, kw_only=True)
class Release:
    """Where one event comes from: a row of ``household_release``, without its ledger number."""

    id: uuid.UUID
    household_id: uuid.UUID
    reason_code: str
    # Nobody, when a rule released it and no person.
    released_by: uuid.UUID | None
    device_id: uuid.UUID | None
    released_at: datetime

    def content_hash(self) -> str:
        """What the ledger keeps of it. This text never changes: a rebuild derives it again."""
        lines = (
            "household-release-v1",
            str(self.id),
            str(self.household_id),
            self.reason_code,
            "" if self.released_by is None else str(self.released_by),
            "" if self.device_id is None else str(self.device_id),
            as_utc_text(self.released_at),
        )
        return hashlib.sha256("\n".join(lines).encode()).hexdigest()


def release(
    db: Session,
    household_ids: Collection[uuid.UUID],
    *,
    held_for: Collection[str],
    reason_code: str,
    actor: Actor,
    device_id: uuid.UUID | None = None,
) -> list[uuid.UUID]:
    """Release those of the households that are held for one of these reasons. Gives their IDs.

    Each gets its source row, its ledger entry and its new version, all in the caller's
    transaction. Audit entries of the caller go before this: it ends with the lock on the ledger.
    """
    found = db.execute(_LOCK, {"ids": list(household_ids), "held_for": list(held_for)}).all()
    if not found:
        return []
    releases = [
        Release(
            id=uuid.uuid4(),
            household_id=row.id,
            reason_code=reason_code,
            released_by=actor.id,
            device_id=device_id,
            released_at=row.now,
        )
        for row in found
    ]
    entries = [
        append(
            db,
            RELEASED,
            subject_id=one.household_id,
            content_hash=one.content_hash(),
            actor=actor,
        )
        for one in releases
    ]
    db.execute(
        _ADD_SOURCE,
        [
            asdict(one) | {"ledger_no": entry.ledger_no}
            for one, entry in zip(releases, entries, strict=True)
        ],
    )
    let_in(db, entries)
    return [one.household_id for one in releases]


def reasons_of(db: Session, ledger_nos: Sequence[int]) -> Mapping[int, str]:
    """Why each was released, by the number of its ledger entry."""
    rows = db.execute(_REASONS, {"ledger_nos": list(ledger_nos)})
    return {row.ledger_no: row.reason_code for row in rows}


class Listed(NamedTuple):
    """A household that a phone lists as held, with the bytes that it has of it."""

    record_id: uuid.UUID
    payload_hash: str


def release_after_expiry(
    db: Session, member_id: uuid.UUID, device_id: uuid.UUID, listed: Sequence[Listed]
) -> None:
    """Called for a member who is signed in, with what the phone lists after a sign-in (PA-34).

    S26 writes the body: which of these households the sign-in releases. Until then a leader's
    decision is the only way.
    """
