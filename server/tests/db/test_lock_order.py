"""Checkpoints and writers never wait for each other in a circle (PA-35).

Every push runs it for a short time. The criterion of S02 is ten minutes, which the nightly run
gives it: CENSUS_LOCK_ORDER_SECONDS=600.
"""

import os
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import Engine, text

from app.core import audit
from app.core.actor import SYSTEM, acting_as
from app.core.db import transaction
from app.modules.ledger import append, verify_audit_checkpoints, verify_chain
from app.worker.jobs.audit_checkpoint import write_checkpoint

SECONDS = float(os.environ.get("CENSUS_LOCK_ORDER_SECONDS", "10"))
WRITERS = 8


def test_no_deadlock_between_writers_and_checkpoints(engine: Engine) -> None:
    stop = threading.Event()

    def write() -> int:
        """Ledger first, audit after it: the order that would deadlock without the rule."""
        written = 0
        with acting_as(SYSTEM):
            while not stop.is_set():
                with transaction(engine) as db:
                    append(
                        db,
                        "submission.received",
                        subject_id=uuid.uuid4(),
                        content_hash="ab" * 32,
                        actor=SYSTEM,
                    )
                    audit.write(db, "retention.pruned", detail={"job": written})
                written += 1
        return written

    def checkpoint() -> int:
        written = 0
        while not stop.wait(1):
            with transaction(engine) as db:
                written += write_checkpoint(db) > 0
        return written

    with ThreadPoolExecutor(WRITERS + 1) as pool:
        checkpoints = pool.submit(checkpoint)
        writers = [pool.submit(write) for _ in range(WRITERS)]
        ends = time.monotonic() + SECONDS
        while time.monotonic() < ends and not any(w.done() for w in (checkpoints, *writers)):
            time.sleep(0.2)
        stop.set()
        entries = sum(writer.result() for writer in writers)
        covered = checkpoints.result()

    with transaction(engine) as db:
        write_checkpoint(db)
    with transaction(engine) as db:
        deadlocks = db.execute(
            text("SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()")
        ).scalar_one()
        assert deadlocks == 0
        assert verify_chain(db) is None
        assert verify_audit_checkpoints(db) is None
    assert entries > 0
    assert covered >= SECONDS / 4
    print(f"{SECONDS:.0f} seconds: {entries} entries, {covered} checkpoints, 0 deadlocks")  # noqa: T201
