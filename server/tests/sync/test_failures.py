"""What goes wrong on the server costs no record, and never the other records of a batch."""

import asyncio
import gzip
import json
import threading
import time
from collections.abc import Callable, Iterator
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import psycopg
import pytest
from anyio import to_thread
from fastapi import Request
from sqlalchemy import event
from starlette.types import Message
from tools.synthetic.format1_records import Record

from app.core.actor import acting_as
from app.core.db import transaction
from app.core.errors import ApiError
from app.modules.ledger import verify_chain
from app.modules.sync import batch
from app.modules.sync.batch import Answer, BatchHandler, Item
from app.modules.sync.resolver import Uploader
from tests.sync.conftest import STORED_IN, Sender, SyncWorld

NOTHING = dict.fromkeys(STORED_IN, 0)


def handled(
    sender: Sender, *records: Record, before_commit: Callable[[], None] | None = None
) -> list[Answer]:
    """As the route handles them, with something that happens just before each COMMIT."""
    state = sender.world.app.state
    phone = sender.phone
    uploader = Uploader(member_id=phone.member_id, device_id=phone.device_id, auth_mode="session")
    handler = BatchHandler(
        state.engine, state.config_table, state.receipt_signer, uploader, before_commit
    )
    items = [
        Item(one.record_id, one.rev, one.payload_hash, str(one.as_item()["payload"]))
        for one in records
    ]
    with acting_as(uploader.actor()):
        return handler.handle(items)


def said(answers: list[Answer]) -> list[tuple[str, str | None]]:
    return [(answer.answer, answer.reason) for answer in answers]


def on_the(turn: int, act: Callable[[], None]) -> Callable[[], None]:
    """Only at the COMMIT of this record, counted from 1."""
    turns = iter(range(1, 1000))
    return lambda: act() if next(turns) == turn else None


def errors(world: SyncWorld) -> list[tuple[str, str]]:
    return [(line["event"], line["record"]) for line in world.log.lines if line["level"] == "ERROR"]


@pytest.fixture
def lock_waits(sync_world: SyncWorld) -> Iterator[list[int]]:
    """How long each transaction of the route may wait for a lock, in milliseconds."""
    waits: list[int] = []
    engine = sync_world.app.state.engine

    @event.listens_for(engine, "before_cursor_execute")
    def note(_connection: object, _cursor: object, statement: str, given: Any, *_: object) -> None:  # noqa: ANN401
        if "lock_timeout" in statement:
            waits.append(int(given["milliseconds"]))

    yield waits
    event.remove(engine, "before_cursor_execute", note)


def test_a_slow_ledger_makes_busy_what_needs_it_and_nothing_else(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    held, new, damaged, newest = sender.records(4)
    sender.answers(held)
    before = sync_world.counts()
    sync_world.set("sync_lock_wait_ms", 100)
    sync_world.set("sync_busy_retry_seconds", 45)
    items = [record.as_item() for record in (new, held, damaged, newest)]
    items[2]["payload_hash"] = "0" * 64
    with psycopg.connect(sync_world.database.admin) as other:
        other.execute("SELECT * FROM ledger_head FOR UPDATE")
        answers = sender.answers(*items)
    assert [(answer["answer"], answer.get("reason")) for answer in answers] == [
        ("try_later", "busy"),
        ("already_held", None),
        ("try_later", "hash_mismatch"),
        ("try_later", "busy"),
    ]
    assert [answer.get("retry_after_seconds") for answer in answers] == [45, None, None, 45]
    assert sync_world.counts() == before
    assert errors(sync_world) == []
    assert [answer["answer"] for answer in sender.answers(new, newest)] == ["received"] * 2


def test_twenty_slow_records_are_answered_before_the_phone_gives_up(
    sync_world: SyncWorld, lock_waits: list[int], monkeypatch: pytest.MonkeyPatch
) -> None:
    """20 waits of 5 seconds would take 100, and the phone hangs up after 30. When the time is over
    and the ledger still locked, the rest is not even tried.
    """
    assert 20 * sync_world.app.state.config_table.integer("sync_lock_wait_ms") > 30_000
    assert batch._LONGEST_WAIT_SECONDS + 5 < 30
    monkeypatch.setattr(batch, "_LONGEST_WAIT_SECONDS", 0.5)
    sender = sync_world.senders[0]
    with psycopg.connect(sync_world.database.admin) as other:
        other.execute("SELECT * FROM ledger_head FOR UPDATE")
        started = time.monotonic()
        answers = sender.answers(*sender.records(20))
        took = time.monotonic() - started
    assert {answer["reason"] for answer in answers} == {"busy"}
    assert took < 5
    assert len(lock_waits) <= 2


def test_a_wait_for_a_free_connection_leaves_less_for_the_locks(
    sync_world: SyncWorld, lock_waits: list[int], monkeypatch: pytest.MonkeyPatch
) -> None:
    """To the phone it is all one wait. A record that comes late is still tried: what it needs may
    be free.
    """
    sender = sync_world.senders[0]
    early, late = sender.records(2)
    assert said(handled(sender, early)) == [("received", None)]
    monkeypatch.setattr(batch, "_LONGEST_WAIT_SECONDS", 0.2)
    engine = sync_world.app.state.engine
    all_of_them = [engine.connect() for _ in range(engine.pool.size())]
    with ThreadPoolExecutor(1) as pool:
        answers = pool.submit(handled, sender, late)
        time.sleep(0.3)
        for connection in all_of_them:
            connection.close()
        assert said(answers.result()) == [("received", None)]
    assert lock_waits == [5000, 1]


def keep_every_thread_busy(seconds: float) -> None:
    """As when very many send at once. To be called on the event loop."""
    threads = to_thread.current_default_thread_limiter()
    others = [object() for _ in range(int(threads.total_tokens))]
    for other in others:
        threads.acquire_on_behalf_of_nowait(other)

    def finish() -> None:
        for other in others:
            threads.release_on_behalf_of(other)

    asyncio.get_running_loop().call_later(seconds, finish)


@pytest.mark.parametrize("packed", [False, True])
@pytest.mark.parametrize("slow", ["the gate", "the threads", "the phone"])
def test_only_what_the_server_makes_a_phone_wait_leaves_less_for_the_locks(
    sync_world: SyncWorld,
    lock_waits: list[int],
    monkeypatch: pytest.MonkeyPatch,
    slow: str,
    packed: bool,
) -> None:
    """A phone that takes long to send its body would else never get through to a busy ledger.
    What is packed waits for a thread once more, to be opened.
    """
    monkeypatch.setattr(batch, "_LONGEST_WAIT_SECONDS", 1)
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    body = json.dumps({"items": [record.as_item()]}).encode()
    if packed:
        body = gzip.compress(body)
    resolvers = sync_world.app.state.resolvers
    look_at = resolvers["device-upload"]

    def look_slowly(request: Request) -> Uploader:
        time.sleep(1.1)
        uploader: Uploader = look_at(request)
        return uploader

    async def receive() -> Message:
        if slow == "the threads":
            keep_every_thread_busy(1.1)
        if slow == "the phone":
            await asyncio.sleep(1.1)
        return {"type": "http.request", "body": body, "more_body": False}

    if slow == "the gate":
        monkeypatch.setitem(resolvers, "device-upload", look_slowly)
    assert sender.send_in_parts(receive, packed=packed)[0]["status"] == 200
    assert sync_world.counts()["submission"] == 1
    assert [wait > 1 for wait in lock_waits] == [slow == "the phone"]


def test_a_lock_on_the_register_is_not_the_records_fault(sync_world: SyncWorld) -> None:
    """Inside the savepoint too: a wait that is over makes the record busy, never unreadable. Only
    its people are locked here, so the row of an unreadable record would go in.
    """
    sender = sync_world.senders[0]
    first, record = sender.records(2)
    sender.answers(first)
    before = sync_world.counts()
    sync_world.set("sync_lock_wait_ms", 100)
    with psycopg.connect(sync_world.database.admin) as other:
        other.execute(
            "INSERT INTO person (id, household_id, position, status, version)"
            " VALUES (%s, %s, 99, 'active', 1)",
            (json.loads(record.payload)["persons"][0]["id"], first.record_id),
        )
        (answer,) = sender.answers(record)
        other.rollback()
    assert (answer["answer"], answer["reason"]) == ("try_later", "busy")
    assert sync_world.counts() == before
    assert sync_world.audited() == []
    assert [answer["answer"] for answer in sender.answers(record)] == ["received"]


def test_a_fault_in_one_record_rolls_back_that_record_alone(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    records = sender.records(3)

    def fail() -> None:
        raise RuntimeError(records[1].payload.decode())

    answers = handled(sender, *records, before_commit=on_the(2, fail))
    assert said(answers) == [("received", None), ("try_later", "busy"), ("received", None)]
    assert answers[1].retry_after_seconds == 30
    stored = sync_world.rows("SELECT record_id, ledger_no FROM submission ORDER BY ledger_no")
    assert stored == [(records[0].record_id, 1), (records[2].record_id, 2)]
    # The text of the error holds the record. The log names only the kind of error.
    assert errors(sync_world) == [("sync_item_failed", str(records[1].record_id))]
    with transaction(sync_world.engine) as db:
        assert verify_chain(db) is None


def test_an_error_meant_for_the_whole_request_ends_it(sync_world: SyncWorld) -> None:
    """The fault switch of S09: the server fails before COMMIT."""
    sender = sync_world.senders[0]
    records = sender.records(3)

    def fail() -> None:
        raise ApiError("internal_error")

    with pytest.raises(ApiError):
        handled(sender, *records, before_commit=on_the(2, fail))
    assert sync_world.rows("SELECT record_id FROM submission") == [(records[0].record_id,)]
    assert sync_world.one("SELECT last_no FROM ledger_head") == (1,)


def test_no_receipt_leaves_before_the_commit_has_returned(sync_world: SyncWorld) -> None:
    """Everything is written and signed, and only COMMIT fails."""
    sync_world.as_admin("""
        CREATE FUNCTION fail_at_commit() RETURNS trigger LANGUAGE plpgsql
            AS $$ BEGIN RAISE EXCEPTION 'synthetic'; END $$;
        CREATE CONSTRAINT TRIGGER at_commit AFTER INSERT ON receipt_log
            DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fail_at_commit();
    """)
    sender = sync_world.senders[0]
    records = sender.records(2)
    answers = sender.answers(*records)
    assert [(answer["answer"], answer["reason"], "receipt" in answer) for answer in answers] == [
        ("try_later", "busy", False)
    ] * 2
    assert sync_world.counts() == NOTHING
    sync_world.as_admin("DROP TRIGGER at_commit ON receipt_log")
    assert [answer["answer"] for answer in sender.answers(*records)] == ["received"] * 2


def test_a_lost_database_keeps_what_was_committed(sync_world: SyncWorld) -> None:
    """The connection goes while the third record is written. The rest is not even tried."""
    sender = sync_world.senders[0]
    records = sender.records(5)

    def cut() -> None:
        sync_world.as_admin(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity"
            " WHERE datname = current_database() AND state = 'idle in transaction'"
        )

    commits = on_the(3, cut)
    answers = handled(sender, *records, before_commit=commits)
    assert said(answers) == [("received", None)] * 2 + [("try_later", "busy")] * 3
    assert errors(sync_world) == [("sync_item_failed", str(records[2].record_id))]
    assert [answer["answer"] for answer in sender.answers(*records)] == [
        *["already_held"] * 2, *["received"] * 3
    ]  # fmt: skip


def test_two_requests_with_one_record_meet_at_the_insert(sync_world: SyncWorld) -> None:
    """The second has looked and found nothing, and waits for the ledger while the first commits."""
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    second_waits = (
        "SELECT count(*) FROM pg_stat_activity"
        " WHERE datname = current_database() AND wait_event_type = 'Lock'"
    )

    with ThreadPoolExecutor(1) as pool:
        others = []

        def send_again() -> None:
            others.append(pool.submit(handled, sender, record))
            ends = time.monotonic() + 10
            while sync_world.one(second_waits) == (0,) and time.monotonic() < ends:
                time.sleep(0.01)
            assert sync_world.one(second_waits) != (0,)

        (first,) = handled(sender, record, before_commit=send_again)
        (second,) = others[0].result()
    assert (first.answer, second.answer, second.original_answer) == (
        "received", "already_held", "received"
    )  # fmt: skip
    assert first.receipt == second.receipt
    # The number that the second had taken went back with it.
    assert sync_world.one("SELECT last_no FROM ledger_head") == (1,)
    assert sync_world.counts()["ledger_entry"] == 1
    assert errors(sync_world) == []


def test_a_fault_of_the_projector_itself_holds_the_record(
    sync_world: SyncWorld, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Not only what it finds wrong with the bytes: a bug in it costs no record either."""
    sender = sync_world.senders[0]
    one, two = sender.records(2)

    def fail(*_given: object) -> None:
        raise KeyError(one.payload.decode())

    with monkeypatch.context() as faulty:
        faulty.setattr(batch, "project", fail)
        assert [answer["reason"] for answer in sender.answers(one)] == ["unreadable"]
    with monkeypatch.context() as faulty:
        faulty.setattr(batch, "parse", fail)
        assert [answer["reason"] for answer in sender.answers(two)] == ["unreadable"]
    assert [row[2] for row in sync_world.audited()] == ["projector_failed"] * 2
    faults = [line["event"] for line in sync_world.log.lines if line["level"] == "ERROR"]
    assert faults == ["projector_failed"] * 2


def test_an_answer_waits_for_its_own_record_only(sync_world: SyncWorld) -> None:
    """Nothing is held between two records: another phone gets in after the first."""
    one, other = sync_world.senders[:2]
    records = one.records(2)
    between = threading.Event()

    def let_the_other_in() -> None:
        between.set()

    answers = handled(one, records[0], before_commit=let_the_other_in)
    assert between.is_set()
    (theirs,) = other.answers(*other.records(1))
    answers += handled(one, records[1])
    assert [answer.receipt.ledger_no for answer in answers if answer.receipt] == [1, 3]
    assert theirs["receipt"]["ledger_no"] == 2
