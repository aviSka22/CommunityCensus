"""``sync.reconcile``: compare submissions, receipts, ledger and phones, once a night."""

from app.modules.sync.reconcile import reconcile
from app.worker.registry import JobRun


def run(job: JobRun) -> None:
    """A difference is a result and no failure: to look again at once would not change it."""
    reconcile(job.engine)
