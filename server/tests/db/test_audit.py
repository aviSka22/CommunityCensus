"""The audit trail: who, what, when, IDs only, and a checkpoint that shows every change."""

import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool

from app.core import audit
from app.core.actor import SYSTEM, Actor, acting_as
from app.core.audit.digest import COLUMNS
from app.core.db import driver_address, transaction
from app.modules.ledger import verify_audit_checkpoints, verify_chain
from app.worker.jobs.audit_checkpoint import write_checkpoint
from tests.conftest import MarkedValues
from tests.databases import CensusDatabase

MEMBER = Actor("member", id=uuid.uuid4(), device_id=uuid.uuid4())
OPERATOR = Actor("technical", label="synthetic.operator")


def write_rows(engine: Engine, count: int, actor: Actor = SYSTEM) -> None:
    with acting_as(actor):
        for number in range(count):
            with transaction(engine) as db:
                audit.write(db, "retention.pruned", detail={"job": number})


@pytest.mark.parametrize("actor", [MEMBER, SYSTEM, OPERATOR], ids=lambda actor: str(actor.type))
def test_each_kind_of_actor_is_named(engine: Engine, actor: Actor) -> None:
    subject = uuid.uuid4()
    with acting_as(actor), transaction(engine) as db:
        audit.write(
            db,
            "access.refused",
            subject=("household", subject),
            outcome="refused",
            reason_code="not_allowed",
            detail={"route": "/v1/health/live", "method": "get"},
        )
    with transaction(engine) as db:
        row = db.execute(text("SELECT * FROM audit_event")).one()
    assert (row.actor_type, row.actor_id, row.actor_label) == (actor.type, actor.id, actor.label)
    assert (row.device_id, row.subject_type, row.subject_id) == (
        actor.device_id,
        "household",
        subject,
    )
    assert (row.action, row.outcome, row.reason_code) == (
        "access.refused",
        "refused",
        "not_allowed",
    )
    assert row.detail == {"route": "/v1/health/live", "method": "get"}


def test_nobody_named_is_an_error_and_not_the_system(engine: Engine) -> None:
    with transaction(engine) as db, pytest.raises(LookupError):
        audit.write(db, "retention.pruned")


@pytest.mark.parametrize(
    ("action", "detail"),
    [
        ("retention.pruned", {"stray": 1}),
        ("retention.pruned", {"job": True}),
        ("retention.pruned", {"job": "1"}),
        ("config.changed", {"key": "Two words"}),
        ("access.refused", {"route": "https://example.org/v1"}),
        ("access.refused", {"route": "/v1/members/0912345678x?name=1"}),
        ("places.list_loaded", {"list_id": "Synthetika"}),
        ("places.list_loaded", {"list_id": "synthetic-0912"}),
    ],
)
def test_only_declared_details_of_the_declared_kind(
    engine: Engine, action: str, detail: dict[str, object]
) -> None:
    with acting_as(SYSTEM), transaction(engine) as db, pytest.raises(ValueError, match="detail"):
        audit.write(db, action, detail=detail)


def test_an_undeclared_action_is_refused(engine: Engine) -> None:
    with acting_as(SYSTEM), transaction(engine) as db, pytest.raises(KeyError):
        audit.write(db, "made.up")


def test_no_marked_value_can_reach_the_trail(engine: Engine, marked_values: MarkedValues) -> None:
    """Every declared key, the reason and the subject type, with each value as text and number."""
    attempts: list[object] = [*marked_values, int(marked_values.number)]
    with acting_as(SYSTEM), transaction(engine) as db:
        for value in attempts:
            for action in audit.ACTIONS.values():
                for key in action.detail:
                    with pytest.raises(ValueError, match="detail") as refused:
                        audit.write(db, action.name, detail={key: value})
                    assert str(value) not in str(refused.value)
        for value in marked_values:
            with pytest.raises(ValueError, match="reason"):
                audit.write(db, "retention.pruned", reason_code=value)
            with pytest.raises(ValueError, match="subject type"):
                audit.write(db, "retention.pruned", subject=(value, uuid.uuid4()))
        audit.write(db, "retention.pruned", detail={"job": 1})
    with transaction(engine) as db:
        (stored,) = db.execute(text("SELECT to_jsonb(a)::text FROM audit_event a")).scalars()
    assert not any(value in stored for value in marked_values)


def test_no_column_is_meant_for_a_personal_field(engine: Engine) -> None:
    with transaction(engine) as db:
        columns = db.execute(text("""
            SELECT column_name FROM information_schema.columns
            WHERE table_name = 'audit_event' ORDER BY ordinal_position
        """)).scalars().all()  # fmt: skip
    assert tuple(columns) == COLUMNS
    personal = ("name", "mobile", "phone", "number", "answer", "note", "text", "message")
    assert not [column for column in columns if any(word in column for word in personal)]


def checkpoints(db: Session) -> list[tuple[int, int, int]]:
    rows = db.execute(
        text("SELECT first_event_id, last_event_id, row_count FROM audit_checkpoint ORDER BY 1")
    )
    return [(row.first_event_id, row.last_event_id, row.row_count) for row in rows]


def test_every_row_written_during_checkpoints_is_covered_once(engine: Engine) -> None:
    writers, each = 8, 625
    with ThreadPoolExecutor(writers) as pool:
        running = [pool.submit(write_rows, engine, each) for _ in range(writers)]
        written = 0
        while not all(writer.done() for writer in running):
            with transaction(engine) as db:
                written += write_checkpoint(db) > 0
        for writer in running:
            writer.result()
    with transaction(engine) as db:
        write_checkpoint(db)
    with transaction(engine) as db:
        assert write_checkpoint(db) == 0
        covered = db.execute(text("""
            SELECT count(*) AS rows, min(c.times) AS least, max(c.times) AS most
            FROM audit_event a CROSS JOIN LATERAL (
                SELECT count(*) AS times FROM audit_checkpoint
                WHERE a.id BETWEEN first_event_id AND last_event_id
            ) c
        """)).one()  # fmt: skip
        assert tuple(covered) == (writers * each, 1, 1)
        assert sum(count for _, _, count in checkpoints(db)) == writers * each
        assert verify_audit_checkpoints(db) is None
        assert verify_chain(db) is None
    assert written > 1


def test_many_rows_are_taken_in_parts(engine: Engine) -> None:
    write_rows(engine, 25)
    for expected in (10, 10, 5, 0):
        with transaction(engine) as db:
            assert write_checkpoint(db, most=10) == expected
    with transaction(engine) as db:
        assert [count for _, _, count in checkpoints(db)] == [10, 10, 5]
        assert verify_audit_checkpoints(db) is None


FORGERIES = (
    "UPDATE audit_event SET action = 'config.changed' WHERE id = 15",
    "UPDATE audit_event SET detail = '{\"job\": 99}' WHERE id = 15",
    "UPDATE audit_event SET at = at + interval '1 microsecond' WHERE id = 15",
    "UPDATE audit_event SET actor_type = 'technical', actor_label = 'x' WHERE id = 15",
    "DELETE FROM audit_event WHERE id = 15",
    "DELETE FROM audit_event WHERE id BETWEEN 11 AND 20",
    "UPDATE audit_event SET id = 1000 WHERE id = 15",
    "UPDATE audit_checkpoint SET row_count = row_count + 1 WHERE last_event_id = 20",
    "UPDATE audit_checkpoint SET content_hash = repeat('0', 64) WHERE last_event_id = 20",
    "UPDATE ledger_entry SET content_hash = repeat('0', 64) WHERE ledger_no = 2",
)


def test_a_changed_row_is_found_and_its_checkpoint_named(
    engine: Engine, database: CensusDatabase
) -> None:
    write_rows(engine, 30)
    for _ in range(3):
        with transaction(engine) as db:
            assert write_checkpoint(db, most=10) == 10
    with Session(create_engine(driver_address(database.admin), poolclass=NullPool)) as forger:
        forger.execute(text("ALTER TABLE audit_event ALTER id SET GENERATED BY DEFAULT"))
        forger.commit()
        for statement in FORGERIES:
            forger.execute(text("SET LOCAL session_replication_role = replica"))
            forger.connection().exec_driver_sql(statement)
            assert verify_audit_checkpoints(forger) == 2, statement
            forger.rollback()
        assert verify_audit_checkpoints(forger) is None
