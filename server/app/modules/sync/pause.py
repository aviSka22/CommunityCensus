"""The pause of the secured markers, for when the server turns out to have lost entries (S17).

Only a proof begins it: an entry that the server once signed for and does not have, and of which no
instruction has told the phones. Until the epoch is raised the same numbers may stand for other
records, so no phone is told any marker. ``raise-epoch`` ends it, because a new epoch makes every
phone send again what it still has.
"""

from sqlalchemy import text
from sqlalchemy.orm import Session

# Many can find the same loss in one moment: whoever holds the row is changing it. And the loss may
# be told while they look, by a new epoch, after which nothing would take the pause back.
_BEGIN = text("""
    UPDATE config SET value = 'true', updated_at = now(), updated_by = :by
    WHERE key = (
        SELECT key FROM config WHERE key = 'markers_paused' AND value = 'false'
        FOR UPDATE SKIP LOCKED
    ) AND (SELECT epoch FROM ledger_head WHERE id = 1) = :epoch
    RETURNING key
""")
# Whatever the row says that is not a clear no.
_IS_ON = text("""
    SELECT NOT EXISTS (SELECT FROM config WHERE key = 'markers_paused' AND value = 'false')
""")
_END = text("""
    UPDATE config SET value = 'false', updated_at = now(), updated_by = :by
    WHERE key = 'markers_paused' AND value <> 'false'
""")


def begin_pause(db: Session, *, epoch: int, by: str) -> bool:
    """Whether this call began it. The first one to find a loss also writes it into the audit."""
    return db.execute(_BEGIN, {"epoch": epoch, "by": by}).one_or_none() is not None


def is_paused(db: Session) -> bool:
    """Whether this ledger lost entries, and no epoch since has told the phones."""
    return bool(db.execute(_IS_ON).scalar_one())


def end_pause(db: Session, *, by: str) -> None:
    """In the transaction that raises the epoch, and nowhere else."""
    db.execute(_END, {"by": by})
