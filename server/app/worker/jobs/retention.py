"""``ops.retention``: remove old by-products through the one function that may (PA-35)."""

from sqlalchemy import text

from app.core import audit
from app.core.db import transaction
from app.worker.registry import JobRun


def run(job: JobRun) -> None:
    with transaction(job.engine) as db:
        pruned = db.execute(text("SELECT pruned_table, pruned_rows FROM prune_byproducts()"))
        counts = {row.pruned_table: row.pruned_rows for row in pruned}
        audit.write(db, "retention.pruned", detail=counts)
