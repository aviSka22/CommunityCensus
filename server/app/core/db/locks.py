"""The audit lock.

Lock order of every transaction (PA-35, PA-51): request row, household rows in ID order, the
audit lock, the ledger head. Everything that writes an audit row or a ledger entry shares the
lock; the checkpoint alone holds it, so that no audit row can commit behind a checkpoint.
"""

from sqlalchemy import text
from sqlalchemy.orm import Session

# Any fixed number does, as long as no other advisory lock ever uses it.
_AUDIT_LOCK = 4_300_020


def share_audit_lock(db: Session) -> None:
    """Until the transaction ends. Asking again in the same transaction does nothing."""
    db.execute(text("SELECT pg_advisory_xact_lock_shared(:key)"), {"key": _AUDIT_LOCK})


def hold_audit_lock(db: Session) -> None:
    """Wait for every writer to finish, and keep new ones out until the transaction ends."""
    db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": _AUDIT_LOCK})
