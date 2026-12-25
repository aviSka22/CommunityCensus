"""Adding to the ledger (data-model.md section 3). Nothing else writes to it."""

import uuid
from dataclasses import asdict

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.actor import Actor
from app.core.db import share_audit_lock
from app.modules.ledger.entry import LedgerEntry
from app.modules.ledger.events import EVENT_TYPES

_HEAD = text("""
    SELECT epoch, last_no, last_entry_hash, clock_timestamp() AS at
    FROM ledger_head WHERE id = 1 FOR UPDATE
""")
_ADD = text("""
    WITH entry AS (
        INSERT INTO ledger_entry
            (ledger_no, epoch, event_type, subject_id, content_hash, previous_hash, entry_hash,
             actor_type, actor_id, at)
        VALUES
            (:ledger_no, :epoch, :event_type, :subject_id, :content_hash, :previous_hash,
             :entry_hash, :actor_type, :actor_id, :at)
    )
    UPDATE ledger_head SET epoch = :epoch, last_no = :ledger_no, last_entry_hash = :entry_hash
    WHERE id = 1
""")


def append(
    db: Session,
    event_type: str,
    *,
    subject_id: uuid.UUID | None,
    content_hash: str,
    actor: Actor,
) -> LedgerEntry:
    """Add one entry in the caller's transaction and give it back.

    The head row stays locked until the caller commits, so entries commit in the order of their
    numbers. Do the slow work first and call this last.
    """
    if EVENT_TYPES[event_type].has_subject != (subject_id is not None):
        raise ValueError(f"the ledger event {event_type} has the wrong subject")
    return _add(db, event_type, content_hash, actor, subject_id=subject_id)


def begin_epoch(db: Session, epoch: int, *, content_hash: str, actor: Actor) -> LedgerEntry:
    """Raise the epoch with its first entry, after a restore (``ops/sync/raise-epoch``) only.

    The content is the signed text of the instruction that tells the phones of it.
    """
    return _add(db, "ledger.epoch_raised", content_hash, actor, new_epoch=epoch)


def _add(
    db: Session,
    event_type: str,
    content_hash: str,
    actor: Actor,
    *,
    subject_id: uuid.UUID | None = None,
    new_epoch: int | None = None,
) -> LedgerEntry:
    share_audit_lock(db)
    head = db.execute(_HEAD).one()
    if new_epoch is not None and new_epoch <= head.epoch:
        raise ValueError("an epoch never comes twice")
    entry = LedgerEntry(
        ledger_no=head.last_no + 1,
        epoch=head.epoch if new_epoch is None else new_epoch,
        event_type=event_type,
        subject_id=subject_id,
        content_hash=content_hash,
        previous_hash=head.last_entry_hash,
        actor_type=actor.type,
        actor_id=actor.id,
        at=head.at,
    )
    db.execute(_ADD, {**asdict(entry), "entry_hash": entry.entry_hash()})
    return entry
