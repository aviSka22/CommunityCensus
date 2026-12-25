"""The worker: due jobs once, failing jobs again and again, and no slot twice."""

import threading
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, time, timedelta

import pytest
from sqlalchemy import Engine, Row, text

from app.core.config import Settings
from app.core.db import transaction
from app.core.instants import INDIAN_TIME
from app.core.settings import ConfigTable
from app.worker.jobs import handlers
from app.worker.loop import Worker
from app.worker.registry import JobError, JobRun
from app.worker.schedule import latest_slot, queue_due_jobs

# What the migrations schedule. The nightly copy is off until live has its own store (S03).
EVERY_KIND = ["audit.checkpoint", "ops.retention", "sync.publish_marker", "sync.reconcile"]


def queue(engine: Engine, kind: str = "fixture", late: timedelta = timedelta(0)) -> int:
    with transaction(engine) as db:
        new = text("INSERT INTO job (kind, run_at) VALUES (:kind, now() - :late) RETURNING id")
        return int(db.execute(new, {"kind": kind, "late": late}).scalar_one())


def job_of(engine: Engine, job: int) -> Row[tuple[object, ...]]:
    with transaction(engine) as db:
        wait = "extract(epoch FROM run_at - clock_timestamp()) / 60 AS minutes_left"
        return db.execute(text(f"SELECT *, {wait} FROM job WHERE id = :id"), {"id": job}).one()


def set_job(engine: Engine, job: int, change: str) -> None:
    with transaction(engine) as db:
        db.execute(text(f"UPDATE job SET {change} WHERE id = :id"), {"id": job})


def worker_with(engine: Engine, handler: Callable[[JobRun], None]) -> Worker:
    return Worker(engine, ConfigTable(engine), {"fixture": handler})


def test_a_due_job_runs_once_and_one_not_due_waits(engine: Engine) -> None:
    ran: list[int] = []
    worker = worker_with(engine, lambda job: ran.append(job.id))
    due = queue(engine)
    early = queue(engine, late=timedelta(minutes=-5))
    assert worker.run_one()
    assert not worker.run_one()
    assert ran == [due]
    done = job_of(engine, due)
    assert (done.state, done.attempts, done.last_error_code) == ("done", 1, None)
    assert done.finished_at is not None
    assert job_of(engine, early).state == "queued"


def test_many_workers_run_each_job_once(engine: Engine) -> None:
    ran: list[int] = []
    jobs = [queue(engine) for _ in range(100)]

    def work() -> None:
        worker = worker_with(engine, lambda job: ran.append(job.id))
        while worker.run_one():
            pass

    with ThreadPoolExecutor(5) as pool:
        for worker in [pool.submit(work) for _ in range(5)]:
            worker.result()
    assert sorted(ran) == jobs


def fails(_job: JobRun) -> None:
    raise JobError("fixture_failed")


def test_a_failing_job_is_tried_five_times(engine: Engine) -> None:
    worker = worker_with(engine, fails)
    job = queue(engine)
    waits = []
    for attempt in range(1, 5):
        assert worker.run_one()
        now = job_of(engine, job)
        assert (now.state, now.attempts, now.last_error_code) == (
            "queued", attempt, "fixture_failed",
        )  # fmt: skip
        waits.append(round(float(now.minutes_left)))
        assert not worker.run_one()
        set_job(engine, job, "run_at = now()")
    assert waits == [1, 5, 30, 60]
    assert worker.run_one()
    last = job_of(engine, job)
    assert (last.state, last.attempts, last.last_error_code) == ("failed", 5, "fixture_failed")
    assert last.finished_at is not None
    assert not worker.run_one()


def test_the_last_wait_is_repeated_for_a_job_with_more_attempts(engine: Engine) -> None:
    worker = worker_with(engine, fails)
    job = queue(engine)
    set_job(engine, job, "max_attempts = 7, attempts = 5")
    assert worker.run_one()
    assert round(float(job_of(engine, job).minutes_left)) == 60


def test_an_unexpected_error_and_an_unknown_kind_have_their_codes(engine: Engine) -> None:
    def breaks(_job: JobRun) -> None:
        raise OSError("text that may hold anything")

    unexpected, unknown = queue(engine), queue(engine, kind="made.up")
    worker = worker_with(engine, breaks)
    assert worker.run_one()
    assert worker.run_one()
    assert job_of(engine, unexpected).last_error_code == "unexpected_error"
    assert job_of(engine, unknown).last_error_code == "unknown_kind"


def test_a_job_whose_worker_died_is_run_again(engine: Engine) -> None:
    ran: list[int] = []
    worker = worker_with(engine, lambda job: ran.append(job.attempt))
    job = queue(engine)
    set_job(engine, job, "state = 'running', attempts = 1, locked_at = now() - interval '14 min'")
    assert not worker.run_one()
    set_job(engine, job, "locked_at = now() - interval '16 min'")
    assert worker.run_one()
    assert ran == [2]
    assert job_of(engine, job).state == "done"


def test_a_job_that_kills_every_worker_ends_as_failed(engine: Engine) -> None:
    worker = worker_with(engine, fails)
    job = queue(engine)
    set_job(engine, job, "state = 'running', attempts = 5, locked_at = now() - interval '1 hour'")
    assert not worker.run_one()
    now = job_of(engine, job)
    assert (now.state, now.last_error_code) == ("failed", "worker_lost")


def test_a_late_worker_does_not_mark_what_is_no_longer_its_own(engine: Engine) -> None:
    job = queue(engine)

    def is_overtaken(_job: JobRun) -> None:
        set_job(engine, job, "attempts = 2")

    assert worker_with(engine, is_overtaken).run_one()
    now = job_of(engine, job)
    assert (now.state, now.attempts) == ("running", 2)


NOW = datetime(2026, 12, 22, 10, 7, 31, tzinfo=UTC)


@pytest.mark.parametrize(
    ("now", "every", "daily", "slot"),
    [
        (NOW, 300, None, datetime(2026, 12, 22, 10, 5, tzinfo=UTC)),
        (NOW, 86_400, None, datetime(2026, 12, 22, tzinfo=UTC)),
        (NOW, None, time(4), datetime(2026, 12, 22, 4, tzinfo=INDIAN_TIME)),
        (NOW, None, time(23), datetime(2026, 12, 21, 23, tzinfo=INDIAN_TIME)),
        # 19:00 in London is half past midnight of the next day in India.
        (NOW.replace(hour=19, minute=0), None, time(0, 15),
         datetime(2026, 12, 23, 0, 15, tzinfo=INDIAN_TIME)),
    ],
)  # fmt: skip
def test_the_newest_slot(
    now: datetime, every: int | None, daily: time | None, slot: datetime
) -> None:
    assert latest_slot(now, every, daily) == slot


def waiting(engine: Engine) -> list[str]:
    with transaction(engine) as db:
        return list(db.execute(text("SELECT kind FROM job ORDER BY kind, id")).scalars())


def test_a_slot_is_queued_once_even_after_a_restart(engine: Engine) -> None:
    with transaction(engine) as db:
        # A long interval, so that no new slot begins while the test runs.
        db.execute(
            text("UPDATE job_schedule SET every_seconds = 86400 * 365 WHERE daily_at IS NULL")
        )
    with ThreadPoolExecutor(4) as pool:
        for done in [pool.submit(queue_due_jobs, engine) for _ in range(12)]:
            done.result()
    assert waiting(engine) == EVERY_KIND
    with transaction(engine) as db:
        db.execute(text("UPDATE job SET state = 'done', finished_at = now()"))
    queue_due_jobs(engine)
    assert waiting(engine) == EVERY_KIND


def test_a_new_slot_waits_for_the_job_of_the_last_one(engine: Engine) -> None:
    queue_due_jobs(engine)
    with transaction(engine) as db:
        db.execute(text("UPDATE job_schedule SET last_slot = last_slot - interval '2 days'"))
    queue_due_jobs(engine)
    assert waiting(engine) == EVERY_KIND


def test_a_schedule_that_is_off_queues_nothing(engine: Engine) -> None:
    with transaction(engine) as db:
        db.execute(text("UPDATE job_schedule SET enabled = false"))
    queue_due_jobs(engine)
    assert waiting(engine) == []


def test_the_loop_runs_what_is_scheduled_and_stops_when_told(
    engine: Engine, settings: Settings
) -> None:
    scheduled = ["audit.checkpoint", "ops.retention", "sync.publish_marker", "sync.reconcile"]
    stop = threading.Event()
    loop = threading.Thread(
        target=Worker(engine, ConfigTable(engine), handlers(settings)).run_until, args=[stop]
    )
    loop.start()
    try:
        for _ in range(100):
            with transaction(engine) as db:
                done = db.execute(
                    text("SELECT kind FROM job WHERE state = 'done' ORDER BY kind")
                ).scalars().all()  # fmt: skip
            if len(done) == len(scheduled):
                break
            stop.wait(0.1)
    finally:
        stop.set()
        loop.join(10)
    assert not loop.is_alive()
    assert done == scheduled
