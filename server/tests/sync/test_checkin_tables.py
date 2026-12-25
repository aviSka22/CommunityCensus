"""What the database itself holds to in the tables of the check-in and of releases (S17)."""

import psycopg
import pytest
from psycopg import errors

from tests.sync.conftest import SyncWorld

SIGNED = "now(), repeat('0', 16), 'none'"
MARKER = (
    "INSERT INTO secured_marker (ledger_epoch, secured_up_to, source, published_at, key_id,"
    " signature) VALUES"
)
INSTRUCTION = (
    "INSERT INTO resend_instruction (ledger_epoch, floor, reason_code, issued_at, key_id,"
    " signature) VALUES"
)
RUN = (
    "INSERT INTO reconciliation_run (started_at, finished_at, ledger_epoch, head_no, result,"
    " chain_ok, submissions_ok, checkpoints_ok) VALUES (now(), now(), 1, 1,"
)


@pytest.mark.parametrize(
    ("statement", "refused"),
    [
        (f"{MARKER} (1, 5, 'standin', {SIGNED})", None),
        # On live a marker always has the copy that it stands for.
        (f"{MARKER} (1, 5, 'offsite', {SIGNED})", errors.CheckViolation),
        (f"{MARKER} (1, 5, 'by_hand', {SIGNED})", errors.CheckViolation),
        (f"{MARKER} (1, 5, 'standin', {SIGNED}), (1, 5, 'standin', {SIGNED})",
         errors.UniqueViolation),
        (f"{INSTRUCTION} (2, 0, 'restore', {SIGNED})", None),
        (f"{INSTRUCTION} (1, 0, 'restore', {SIGNED})", errors.CheckViolation),
        (f"{INSTRUCTION} (2, 5, 'restore', {SIGNED}), (2, 6, 'restore', {SIGNED})",
         errors.UniqueViolation),
        (f"{RUN} 'balanced', true, true, true)", None),
        # A run that did not look at everything never says that all is well.
        (f"{RUN} 'balanced', true, NULL, true)", errors.CheckViolation),
        (f"{RUN} 'balanced', true, true, false)", errors.CheckViolation),
        (f"{RUN} 'failed', NULL, NULL, NULL)", None),
    ],
)  # fmt: skip
def test_what_the_database_takes(
    sync_world: SyncWorld, statement: str, refused: type[psycopg.Error] | None
) -> None:
    with psycopg.connect(sync_world.database.app, autocommit=True) as app:
        if refused is None:
            app.execute(statement.encode())
        else:
            with pytest.raises(refused):
                app.execute(statement.encode())


def test_a_report_is_replaced_and_never_deleted(sync_world: SyncWorld) -> None:
    """Not by the release login either."""
    sync_world.senders[0].check_in()
    with psycopg.connect(sync_world.database.release, autocommit=True) as release:
        for statement in ("DELETE FROM device_report", "TRUNCATE device_report"):
            with pytest.raises(psycopg.Error) as refused:
                release.execute(statement.encode())
            assert refused.value.sqlstate == "CC001"
    assert sync_world.one("SELECT count(*) FROM device_report") == (1,)


def test_the_two_jobs_have_their_times(sync_world: SyncWorld) -> None:
    assert sync_world.rows(
        "SELECT name, kind, every_seconds, daily_at::text, enabled FROM job_schedule"
        " WHERE name LIKE 'sync.%' ORDER BY name"
    ) == [
        ("sync.publish_marker", "sync.publish_marker", 900, None, True),
        ("sync.reconcile", "sync.reconcile", None, "03:00:00", True),
    ]
