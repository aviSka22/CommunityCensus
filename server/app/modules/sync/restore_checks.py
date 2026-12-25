"""What a restore check says of the copies, and so of the secured markers and the trim (S17).

No night can prove that the key of its holders opens a copy. Only a restore check does
(``app/core/ops/restore.py``). Every copy is made like the one before it, so what a check finds
wrong is wrong in all copies since. Only the same copy or a newer one can put it right: an older one
may be from before the fault.
"""

from sqlalchemy import text
from sqlalchemy.orm import Session

# A check that names no copy and never came to a file says nothing: somebody mistyped the key. But
# after a restore this database does not know the copies that came after its own. One of those is
# taken to be as new as its check.
_IN_DOUBT = text("""
    WITH restore_check AS (
        SELECT r.environment, r.result, r.detail ->> 'step' AS step, r.finished_at, r.manifest_key,
               c.finished_at AS copied_at
        FROM backup_run r
            LEFT JOIN backup_run c ON c.kind = 'nightly_copy' AND c.manifest_key = r.manifest_key
        WHERE r.kind = 'restore_verify'
    )
    SELECT EXISTS (
        SELECT FROM restore_check f
        WHERE f.result = 'failed'
            AND (f.copied_at IS NOT NULL OR f.step NOT IN ('prepare', 'target', 'manifest'))
            AND NOT EXISTS (
                SELECT FROM restore_check p
                WHERE p.result = 'verified' AND p.environment = f.environment
                    AND p.finished_at > f.finished_at
                    AND (p.manifest_key = f.manifest_key
                         OR p.copied_at > coalesce(f.copied_at, f.finished_at))
            )
    )
""")


def copies_are_in_doubt(db: Session) -> bool:
    """Whether a check failed that nothing has put right. Then no marker is made or told, and no
    held list is signed, so that no phone lets anything go."""
    in_doubt: bool = db.execute(_IN_DOUBT).scalar_one()
    return in_doubt
