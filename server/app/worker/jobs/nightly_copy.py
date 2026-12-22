"""``backup.nightly_copy``: the off-site copy, as often as its schedule says."""

from sqlalchemy import Engine, text

from app.core.config import Settings
from app.core.db import transaction
from app.core.ops.backup import NightlyCopy
from app.worker.registry import Handler, JobError, JobRun


def handler(settings: Settings) -> Handler:
    def run(job: JobRun) -> None:
        if settings.offsite_bucket is None:
            raise JobError("no_offsite_store")
        failed_at = NightlyCopy(settings, job.engine, job.config).make().failed_at
        if failed_at is not None:
            raise JobError(failed_at.code)

    return run


def follow_settings(engine: Engine, settings: Settings) -> None:
    """The schedule runs exactly where the environment names an off-site store."""
    with transaction(engine) as db:
        db.execute(
            text("""
                UPDATE job_schedule SET enabled = :named
                WHERE name = 'backup.nightly_copy' AND enabled <> :named
            """),
            {"named": settings.offsite_bucket is not None},
        )
