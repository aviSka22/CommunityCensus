"""Turn the rows of ``job_schedule`` into jobs, one for each slot."""

from datetime import UTC, datetime, time, timedelta, timezone

from sqlalchemy import Engine, text

from app.core.db import transaction

# India has one time and no summer time.
INDIAN_TIME = timezone(timedelta(hours=5, minutes=30))
_START = datetime(1970, 1, 1, tzinfo=UTC)

# Rows that another worker is looking at are left to it.
_ENABLED = text("""
    SELECT name, kind, every_seconds, daily_at, last_slot, clock_timestamp() AS now
    FROM job_schedule WHERE enabled ORDER BY name FOR UPDATE SKIP LOCKED
""")
_QUEUE = text("""
    INSERT INTO job (kind, unique_key) VALUES (:kind, :unique_key)
    ON CONFLICT (unique_key) WHERE state IN ('queued', 'running') DO NOTHING
""")
_TAKEN = text("UPDATE job_schedule SET last_slot = :slot WHERE name = :name")


def latest_slot(now: datetime, every_seconds: int | None, daily_at: time | None) -> datetime:
    """The newest moment, not after ``now``, at which the job was due."""
    if every_seconds is not None:
        return now - (now - _START) % timedelta(seconds=every_seconds)
    if daily_at is None:
        raise ValueError("a schedule has an interval or a time of day")
    today = datetime.combine(now.astimezone(INDIAN_TIME).date(), daily_at, INDIAN_TIME)
    return today if today <= now else today - timedelta(days=1)


def queue_due_jobs(engine: Engine) -> None:
    """Queue one job for each schedule whose newest slot was not queued yet.

    Slots missed while no worker ran are made up for by one job, not by one each. A schedule
    whose last job still waits or runs gets no second one: both would do the same work.
    """
    with transaction(engine) as db:
        for row in db.execute(_ENABLED).all():
            slot = latest_slot(row.now, row.every_seconds, row.daily_at)
            if row.last_slot is None or row.last_slot < slot:
                db.execute(_QUEUE, {"kind": row.kind, "unique_key": f"schedule:{row.name}"})
                db.execute(_TAKEN, {"slot": slot, "name": row.name})
