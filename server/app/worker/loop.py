"""The one worker: take a due job, run it, mark it, and rest when there is none."""

import logging
import threading
from collections.abc import Mapping
from typing import Any

from sqlalchemy import Engine, Row, text
from sqlalchemy.exc import SQLAlchemyError

from app.core.actor import SYSTEM, acting_as
from app.core.db import transaction
from app.core.settings import ConfigTable
from app.worker.registry import Handler, JobError, JobRun
from app.worker.schedule import queue_due_jobs

_logger = logging.getLogger("app.worker")

# Minutes to wait after the first, second, third and every later failed attempt.
_WAITS = (1, 5, 30, 60)

_TAKE = text("""
    UPDATE job SET state = 'running', attempts = attempts + 1, locked_at = clock_timestamp()
    WHERE id = (
        SELECT id FROM job
        WHERE (state = 'queued' AND run_at <= clock_timestamp())
           OR (state = 'running' AND attempts < max_attempts
               AND locked_at < clock_timestamp() - make_interval(mins => :stale_minutes))
        ORDER BY run_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    RETURNING id, kind, payload, attempts, max_attempts
""")
# A job whose worker died at every attempt would otherwise kill the next worker for ever.
_GIVE_UP = text("""
    UPDATE job
    SET state = 'failed', last_error_code = 'worker_lost', finished_at = clock_timestamp()
    WHERE state = 'running' AND attempts >= max_attempts
      AND locked_at < clock_timestamp() - make_interval(mins => :stale_minutes)
    RETURNING id, kind
""")
# The attempt number makes sure that a worker marks only what is still its own.
_DONE = text("""
    UPDATE job SET state = 'done', finished_at = clock_timestamp(), last_error_code = NULL
    WHERE id = :id AND state = 'running' AND attempts = :attempt
""")
_AGAIN = text("""
    UPDATE job SET state = 'queued', locked_at = NULL, last_error_code = :error,
        run_at = clock_timestamp() + make_interval(mins => :wait)
    WHERE id = :id AND state = 'running' AND attempts = :attempt
""")
_FAILED = text("""
    UPDATE job SET state = 'failed', finished_at = clock_timestamp(), last_error_code = :error
    WHERE id = :id AND state = 'running' AND attempts = :attempt
""")


class Worker:
    """Runs one job at a time. A second worker beside it, during a deployment, does no harm."""

    def __init__(
        self, engine: Engine, config: ConfigTable, handlers: Mapping[str, Handler]
    ) -> None:
        self._engine = engine
        self._config = config
        self._handlers = handlers

    def run_until(self, stop: threading.Event) -> None:
        """Until ``stop`` is set. The job in hand is finished first."""
        while not stop.is_set():
            try:
                queue_due_jobs(self._engine)
                while not stop.is_set() and self.run_one():
                    pass
            except SQLAlchemyError:
                # Nothing is lost: every job is in the database, and the loop comes back to it.
                _logger.exception("worker_database_error")
            stop.wait(self._config.integer("worker.poll_seconds"))

    def run_one(self) -> bool:
        """Run the job that is due longest. False when none is."""
        stale = {"stale_minutes": self._config.integer("worker.stale_lock_minutes")}
        with transaction(self._engine) as db:
            for lost in db.execute(_GIVE_UP, stale):
                _logger.error("job_failed", extra={"fields": {"job": lost.id, "kind": lost.kind}})
            job = db.execute(_TAKE, stale).one_or_none()
        if job is None:
            return False
        error = self._attempt(job)
        with transaction(self._engine) as db:
            mine = {"id": job.id, "attempt": job.attempts}
            if error is None:
                db.execute(_DONE, mine)
            elif job.attempts >= job.max_attempts:
                db.execute(_FAILED, {**mine, "error": error})
            else:
                wait = _WAITS[min(job.attempts, len(_WAITS)) - 1]
                db.execute(_AGAIN, {**mine, "error": error, "wait": wait})
        return True

    def _attempt(self, job: Row[Any]) -> str | None:
        """The error's code, or None when the attempt went well."""
        fields = {"job": job.id, "kind": job.kind, "attempt": job.attempts}
        handler = self._handlers.get(job.kind)
        if handler is None:
            _logger.error("job_of_unknown_kind", extra={"fields": fields})
            return "unknown_kind"
        run = JobRun(job.id, job.kind, job.payload, job.attempts, self._engine, self._config)
        try:
            with acting_as(SYSTEM):
                handler(run)
        except JobError as error:
            _logger.warning("job_error", extra={"fields": {**fields, "reason": error.code}})
            return error.code
        except Exception:
            _logger.exception("job_error", extra={"fields": fields})
            return "unexpected_error"
        _logger.info("job_done", extra={"fields": fields})
        return None
