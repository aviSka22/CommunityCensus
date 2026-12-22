"""Prove that nothing stored was changed. S17 runs these every night."""

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.audit.digest import NO_HASH, content_hash, digest_rows
from app.modules.ledger.entry import LedgerEntry

_FETCHED_AT_ONCE = 1000

_ENTRIES = text("""
    SELECT ledger_no, epoch, event_type, subject_id, content_hash, previous_hash, actor_type,
           actor_id, at, entry_hash
    FROM ledger_entry WHERE ledger_no BETWEEN :from_no AND :to_no ORDER BY ledger_no
""").execution_options(yield_per=_FETCHED_AT_ONCE)

# The database compares, so that the bytes of every record need not travel.
_BAD_SUBMISSIONS = text("""
    SELECT s.ledger_no FROM submission s LEFT JOIN ledger_entry e USING (ledger_no)
    WHERE s.ledger_no >= :from_no AND (
        e.event_type IS DISTINCT FROM 'submission.received'
        OR e.subject_id IS DISTINCT FROM s.record_id
        OR e.content_hash IS DISTINCT FROM s.payload_hash
        OR NOT (s.erased OR encode(sha256(s.payload), 'hex') = s.payload_hash)
    )
    UNION ALL
    SELECT e.ledger_no FROM ledger_entry e
    WHERE e.ledger_no >= :from_no AND e.event_type = 'submission.received'
        AND NOT EXISTS (SELECT FROM submission s WHERE s.ledger_no = e.ledger_no)
    ORDER BY 1
""")

_CHECKPOINTS = text("""
    SELECT c.*, e.content_hash AS entry_content_hash, e.event_type
    FROM audit_checkpoint c LEFT JOIN ledger_entry e USING (ledger_no)
    ORDER BY c.ledger_no
""")


def verify_chain(db: Session, from_no: int = 1, to_no: int | None = None) -> int | None:
    """The first bad number, or None. Without ``to_no`` it runs to the head and checks it too."""
    head = db.execute(text("SELECT last_no, last_entry_hash FROM ledger_head")).one()
    last = head.last_no if to_no is None else to_no
    expected = from_no
    previous = NO_HASH
    if from_no > 1:
        before = db.execute(
            text("SELECT entry_hash FROM ledger_entry WHERE ledger_no = :no"), {"no": from_no - 1}
        ).scalar()
        if before is None:
            return from_no - 1
        previous = before
    # The block closes the database's cursor when a bad entry ends the reading early.
    with db.execute(_ENTRIES, {"from_no": from_no, "to_no": last}) as rows:
        for *fields, stored_hash in rows:
            entry = LedgerEntry(*fields)
            if (
                entry.ledger_no != expected
                or entry.previous_hash != previous
                or entry.entry_hash() != stored_hash
            ):
                return expected
            previous = stored_hash
            expected += 1
    if expected <= last:
        return expected
    if to_no is None and previous != head.last_entry_hash:
        return int(head.last_no)
    return None


def verify_submissions(db: Session, from_no: int = 1) -> list[int]:
    """The ledger numbers whose submission, bytes, hash and entry do not belong together."""
    return list(db.execute(_BAD_SUBMISSIONS, {"from_no": from_no}).scalars())


def verify_audit_checkpoints(db: Session, from_no: int = 1) -> int | None:
    """The ledger number of the first bad checkpoint, or None.

    The rows are recomputed for the checkpoints numbered ``from_no`` and above.
    """
    previous, last_event_id = NO_HASH, 0
    for checkpoint in db.execute(_CHECKPOINTS).all():
        if (
            checkpoint.previous_content_hash != previous
            or checkpoint.event_type != "audit.checkpoint"
            or checkpoint.entry_content_hash != checkpoint.content_hash
        ):
            return int(checkpoint.ledger_no)
        if checkpoint.ledger_no >= from_no:
            rows = digest_rows(db, after=last_event_id, up_to=checkpoint.last_event_id)
            if (
                rows is None
                or rows.first_event_id != checkpoint.first_event_id
                or rows.last_event_id != checkpoint.last_event_id
                or rows.row_count != checkpoint.row_count
                or rows.rows_hash != checkpoint.rows_hash
                or content_hash(previous, rows) != checkpoint.content_hash
            ):
                return int(checkpoint.ledger_no)
        previous, last_event_id = checkpoint.content_hash, checkpoint.last_event_id
    return None
