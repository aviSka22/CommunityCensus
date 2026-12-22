"""``audit.checkpoint``: put the hash of the new audit rows into the ledger."""

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.actor import SYSTEM
from app.core.audit.digest import NO_HASH, content_hash, digest_rows
from app.core.db import hold_audit_lock, transaction
from app.modules.ledger import LedgerEntry, append
from app.worker.registry import JobRun

# Every writer waits while a checkpoint reads. After a long pause the rows are taken in parts,
# so that nobody waits for more than a moment.
_MOST_ROWS = 20_000

_LAST = text("""
    SELECT last_event_id, content_hash FROM audit_checkpoint ORDER BY ledger_no DESC LIMIT 1
""")
_ADD = text("""
    INSERT INTO audit_checkpoint
        (ledger_no, first_event_id, last_event_id, row_count, rows_hash, previous_content_hash,
         content_hash, at)
    VALUES
        (:ledger_no, :first_event_id, :last_event_id, :row_count, :rows_hash, :previous,
         :content_hash, :at)
""")


def run(job: JobRun) -> None:
    more = True
    while more:
        with transaction(job.engine) as db:
            more = write_checkpoint(db) == _MOST_ROWS


def write_checkpoint(db: Session, most: int = _MOST_ROWS) -> int:
    """Cover the rows after the last checkpoint. Gives their number; with none it writes nothing."""
    hold_audit_lock(db)
    last = db.execute(_LAST).one_or_none()
    previous = NO_HASH if last is None else last.content_hash
    rows = digest_rows(db, after=0 if last is None else last.last_event_id, most=most)
    if rows is None:
        return 0
    content = content_hash(previous, rows)
    entry: LedgerEntry = append(
        db, "audit.checkpoint", subject_id=None, content_hash=content, actor=SYSTEM
    )
    db.execute(
        _ADD,
        {
            "ledger_no": entry.ledger_no,
            "first_event_id": rows.first_event_id,
            "last_event_id": rows.last_event_id,
            "row_count": rows.row_count,
            "rows_hash": rows.rows_hash,
            "previous": previous,
            "content_hash": content,
            "at": entry.at,
        },
    )
    return rows.row_count
