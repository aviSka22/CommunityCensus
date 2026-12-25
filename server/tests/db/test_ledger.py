"""The ledger: numbers without a gap, a chain that shows every change."""

import hashlib
import threading
import uuid
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime

import pytest
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool
from tools.synthetic.submissions import append_submissions, phone_of

from app.core.actor import SYSTEM, Actor
from app.core.db import driver_address, transaction
from app.modules.ledger import (
    LedgerEntry,
    append,
    begin_epoch,
    verify_chain,
    verify_submissions,
)
from tests.databases import CensusDatabase

MEMBER = phone_of(1)
SOME_HASH = "ab" * 32


def add_entries(engine: Engine, count: int, actor: Actor = MEMBER) -> None:
    for _ in range(count):
        with transaction(engine) as db:
            append(
                db,
                "submission.received",
                subject_id=uuid.uuid4(),
                content_hash=SOME_HASH,
                actor=actor,
            )


def head_of(engine: Engine) -> tuple[int, str]:
    with transaction(engine) as db:
        row = db.execute(text("SELECT last_no, last_entry_hash FROM ledger_head")).one()
        return row.last_no, row.last_entry_hash


def test_the_text_of_an_entry_never_changes() -> None:
    """Computed once by hand. If this fails, every stored entry would fail to verify."""
    entry = LedgerEntry(
        ledger_no=7,
        epoch=1,
        event_type="submission.received",
        subject_id=uuid.UUID("00000000-0000-4000-8000-00000000000a"),
        content_hash="aa" * 32,
        previous_hash="bb" * 32,
        actor_type="member",
        actor_id=uuid.UUID("00000000-0000-4000-8000-00000000000B"),
        at=datetime(2026, 1, 31, 18, 30, 0, 42, tzinfo=UTC),
    )
    fixed = (
        "ledger-entry-v1\n7\n1\nsubmission.received\n00000000-0000-4000-8000-00000000000a\n"
        + "aa" * 32
        + "\n"
        + "bb" * 32
        + "\nmember\n00000000-0000-4000-8000-00000000000b\n2026-01-31T18:30:00.000042Z"
    )
    assert entry.entry_hash() == hashlib.sha256(fixed.encode()).hexdigest()


def test_ten_writers_make_one_chain_and_no_reader_sees_a_gap(engine: Engine) -> None:
    writers, each, reads = 10, 1000, 1000
    finished = threading.Event()

    def read() -> int:
        """Until the writers are done, and never fewer than ``reads`` times."""
        seen = 0
        with engine.connect() as connection:
            while seen < reads or not finished.is_set():
                row = connection.execute(
                    text("SELECT count(*) AS held, coalesce(max(ledger_no), 0) AS top"
                         " FROM ledger_entry")
                ).one()  # fmt: skip
                connection.rollback()
                assert row.held == row.top
                seen += 1
        return seen

    with ThreadPoolExecutor(writers + 1) as pool:
        reader = pool.submit(read)
        try:
            for done in [pool.submit(add_entries, engine, each) for _ in range(writers)]:
                done.result()
        finally:
            finished.set()
        assert reader.result() >= reads

    with transaction(engine) as db:
        held, lowest, highest = db.execute(
            text("SELECT count(DISTINCT ledger_no), min(ledger_no), max(ledger_no)"
                 " FROM ledger_entry")
        ).one()  # fmt: skip
        assert (held, lowest, highest) == (writers * each, 1, writers * each)
        assert verify_chain(db) is None
    assert head_of(engine)[0] == writers * each


def test_a_rolled_back_append_leaves_nothing(engine: Engine) -> None:
    add_entries(engine, 2)
    before = head_of(engine)

    def fail_after_appending() -> None:
        with transaction(engine) as db:
            append(db, "audit.checkpoint", subject_id=None, content_hash=SOME_HASH, actor=MEMBER)
            raise OSError("on purpose")

    with pytest.raises(OSError, match="on purpose"):
        fail_after_appending()
    assert head_of(engine) == before
    add_entries(engine, 1)
    assert head_of(engine)[0] == before[0] + 1
    with transaction(engine) as db:
        assert verify_chain(db) is None


@pytest.mark.parametrize(("event", "subject"), [("submission.received", None),
                                                ("audit.checkpoint", uuid.uuid4())])  # fmt: skip
def test_an_event_must_have_the_right_subject(
    engine: Engine, event: str, subject: uuid.UUID | None
) -> None:
    with transaction(engine) as db, pytest.raises(ValueError, match="wrong subject"):
        append(db, event, subject_id=subject, content_hash=SOME_HASH, actor=MEMBER)


def test_a_new_epoch_goes_on_from_the_last_entry(engine: Engine) -> None:
    """After a restore (S17). An epoch never comes twice, and one that was skipped is no fault."""
    add_entries(engine, 3)
    with transaction(engine) as db:
        entry = begin_epoch(db, 3, content_hash=SOME_HASH, actor=SYSTEM)
    assert (entry.ledger_no, entry.epoch, entry.event_type) == (4, 3, "ledger.epoch_raised")
    for epoch in (2, 3):
        with transaction(engine) as db, pytest.raises(ValueError, match="never comes twice"):
            begin_epoch(db, epoch, content_hash=SOME_HASH, actor=SYSTEM)
    add_entries(engine, 2)
    with transaction(engine) as db:
        assert verify_chain(db) is None
        epochs = db.execute(
            text("SELECT array_agg(epoch ORDER BY ledger_no) FROM ledger_entry")
        ).scalar_one()
    assert epochs == [1, 1, 1, 3, 3, 3]


FORGERIES = {
    "ledger_no": "ledger_no + 100000",
    "epoch": "epoch + 1",
    "event_type": "'audit.checkpoint'",
    "subject_id": "gen_random_uuid()",
    "content_hash": "repeat('0', 64)",
    "previous_hash": "repeat('0', 64)",
    "entry_hash": "repeat('0', 64)",
    "actor_type": "'system', actor_id = NULL",
    "actor_id": "gen_random_uuid()",
    "at": "at + interval '1 microsecond'",
}


@pytest.fixture
def forger(database: CensusDatabase) -> Iterator[Session]:
    """An admin who switches every trigger and constraint off. Only the hashes are left."""
    admin = create_engine(driver_address(database.admin), poolclass=NullPool)
    with Session(admin) as session:
        yield session


def forge(forger: Session, statement: str) -> None:
    forger.execute(text("SET LOCAL session_replication_role = replica"))
    forger.execute(text(statement))


def test_any_changed_field_is_found(engine: Engine, forger: Session) -> None:
    append_submissions(engine, seed=2, count=520)
    columns = forger.execute(
        text("SELECT column_name FROM information_schema.columns WHERE table_name = 'ledger_entry'")
    )
    assert set(columns.scalars()) == set(FORGERIES)
    for column, value in FORGERIES.items():
        forge(forger, f"UPDATE ledger_entry SET {column} = {value} WHERE ledger_no = 500")
        assert verify_chain(forger) == 500, column
        assert verify_chain(forger, 400, 510) == 500, column
        forger.rollback()
    assert verify_chain(forger) is None


def test_a_removed_entry_is_found(engine: Engine, forger: Session) -> None:
    add_entries(engine, 5)
    for gone in (1, 3, 5):
        forge(forger, f"DELETE FROM ledger_entry WHERE ledger_no = {gone}")
        assert verify_chain(forger) == gone
        forger.rollback()


def test_a_changed_head_is_found(engine: Engine, forger: Session) -> None:
    add_entries(engine, 5)
    forge(forger, "UPDATE ledger_head SET last_entry_hash = repeat('0', 64)")
    assert verify_chain(forger) == 5
    assert verify_chain(forger, 1, 5) is None


SUBMISSION_FORGERIES = (
    "UPDATE submission SET payload_hash = repeat('0', 64) WHERE ledger_no = 3",
    "UPDATE submission SET payload = 'x', payload_hash = md5('x') || md5('y') WHERE ledger_no = 3",
    "UPDATE submission SET record_id = gen_random_uuid() WHERE ledger_no = 3",
    "UPDATE ledger_entry SET content_hash = repeat('0', 64) WHERE ledger_no = 3",
    "UPDATE ledger_entry SET event_type = 'audit.checkpoint' WHERE ledger_no = 3",
    "DELETE FROM submission WHERE ledger_no = 3",
    "DELETE FROM ledger_entry WHERE ledger_no = 3",
)


@pytest.mark.parametrize("statement", SUBMISSION_FORGERIES)
def test_a_submission_apart_from_its_entry_is_found(
    engine: Engine, forger: Session, statement: str
) -> None:
    append_submissions(engine, seed=4, count=5)
    assert verify_submissions(forger) == []
    # The table's own check on the hash would refuse some of these before the verifier sees them.
    forger.execute(text("ALTER TABLE submission DROP CONSTRAINT submission_bytes_match_hash"))
    forge(forger, statement)
    assert verify_submissions(forger) == [3]
    assert verify_submissions(forger, from_no=4) == []
