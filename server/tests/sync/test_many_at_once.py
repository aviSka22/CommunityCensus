"""Many phones at once: one copy of each record, one chain without a gap, and no circle of locks.

Every push runs the two long ones for a short time. The numbers of S08's criteria, 10,000 records
and five minutes, are what the weekly run gives them: CENSUS_SYNC_RECORDS_PER_PHONE=1000 and
CENSUS_SYNC_LOCK_ORDER_SECONDS=300.
"""

import dataclasses
import hashlib
import os
import threading
import time
import uuid
from collections import Counter
from collections.abc import Sequence
from concurrent.futures import Future, ThreadPoolExecutor
from datetime import UTC, datetime
from typing import Any

import pytest
from sqlalchemy.orm import Session

from app.core.actor import Actor
from app.core.db import transaction
from app.modules.ledger import verify_audit_checkpoints, verify_chain
from app.modules.sync.checkin.parts import releases
from app.modules.sync.release import Listed, release
from app.worker.jobs.audit_checkpoint import write_checkpoint
from tests.sync.conftest import FIRST_MARKERS, MEMBERS, Json, Sender, SyncWorld

RECORDS_PER_PHONE = int(os.environ.get("CENSUS_SYNC_RECORDS_PER_PHONE", "60"))
LOCK_ORDER_SECONDS = float(os.environ.get("CENSUS_SYNC_LOCK_ORDER_SECONDS", "10"))
PHONES = 10
BATCH = 20
EMPTY = hashlib.sha256(b"").hexdigest()


def ten_phones(world: SyncWorld) -> list[Sender]:
    return [*world.senders, *(world.sender(number) for number in range(MEMBERS, PHONES))]


def test_ten_requests_with_one_record_store_it_once(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    together = threading.Barrier(10)

    def send() -> Json:
        together.wait()
        (answer,) = sender.answers(record)
        return answer

    with ThreadPoolExecutor(10) as pool:
        answers = [sent.result() for sent in [pool.submit(send) for _ in range(10)]]
    assert Counter(answer["answer"] for answer in answers) == {"received": 1, "already_held": 9}
    assert all(answer["receipt"] == answers[0]["receipt"] for answer in answers)
    assert sync_world.signs_for(answers[0], record)
    counts = sync_world.counts()
    assert (counts["submission"], counts["ledger_entry"], counts["receipt_log"]) == (1, 1, 1)
    assert sync_world.audited() == []


def test_ten_phones_at_once_leave_a_chain_without_a_gap(sync_world: SyncWorld) -> None:
    phones = ten_phones(sync_world)

    def send(phone: Sender) -> int:
        good = 0
        for _ in range(RECORDS_PER_PHONE // BATCH):
            records = phone.records(BATCH)
            answers = phone.answers(*records)
            good += sum(
                answer["answer"] == "received" and sync_world.signs_for(answer, record)
                for answer, record in zip(answers, records, strict=True)
            )
        return good

    started = time.monotonic()
    with ThreadPoolExecutor(PHONES) as pool:
        good = list(pool.map(send, phones))
    took = time.monotonic() - started
    expected = PHONES * RECORDS_PER_PHONE
    assert good == [RECORDS_PER_PHONE] * PHONES
    counts = sync_world.counts()
    assert (counts["submission"], counts["ledger_entry"], counts["receipt_log"]) == (expected,) * 3
    assert sync_world.one("SELECT min(ledger_no), max(ledger_no) FROM ledger_entry") == (
        1,
        expected,
    )
    with transaction(sync_world.engine) as db:
        assert verify_chain(db) is None
    print(f"{expected} records in {took:.1f} s, {expected / took:.0f} a second")  # noqa: T201


def test_no_deadlock_between_arrivals_and_checkpoints(
    sync_world: SyncWorld, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Records that write an audit row after the ledger entry, beside a checkpoint every second,
    which takes the same two locks (PA-35). A phone that checks in does all of it in one
    transaction: it releases households, and then it shows the receipt of a lost one (S17).
    """
    phones = ten_phones(sync_world)
    monkeypatch.setattr(releases, "release_after_expiry", _release_all)
    stop = threading.Event()

    def send(phone: Sender) -> Counter[str]:
        said: Counter[str] = Counter()
        while not stop.is_set():
            good, damaged = phone.records(2)
            answers = phone.answers(
                good,
                {**damaged.as_item(), "payload_hash": "0" * 64},
                phone.record(phone.made + 10**6, answers={}),
                dataclasses.replace(good, payload_hash=EMPTY, payload=b""),
            )
            said.update(f"{answer['answer']} {answer.get('reason')}" for answer in answers)
        return said

    def checkpoint() -> int:
        written = 0
        while not stop.wait(1):
            with transaction(sync_world.engine) as db:
                written += write_checkpoint(db) > 0
        return written

    with ThreadPoolExecutor(PHONES + 2) as pool:
        checkpoints = pool.submit(checkpoint)
        coming_back = pool.submit(_come_back, sync_world, stop)
        sending = [pool.submit(send, phone) for phone in phones]
        ends = time.monotonic() + LOCK_ORDER_SECONDS
        # None of them is done before it is told to stop, unless it failed.
        everyone: list[Future[Any]] = [checkpoints, coming_back, *sending]
        while time.monotonic() < ends and not any(one.done() for one in everyone):
            time.sleep(0.2)
        stop.set()
        said = sum((one.result() for one in sending), Counter[str]())
        covered = checkpoints.result()
        released = coming_back.result()

    with transaction(sync_world.engine) as db:
        write_checkpoint(db)
    with transaction(sync_world.engine) as db:
        assert verify_chain(db) is None
        assert verify_audit_checkpoints(db) is None
    assert sync_world.one(
        "SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()"
    ) == (0,)
    rounds = said["received None"]
    assert said == {
        "received None": rounds,
        "try_later hash_mismatch": rounds,
        "held unreadable": rounds,
        "already_held None": rounds,
    }
    assert rounds > 0
    assert covered >= LOCK_ORDER_SECONDS / 4
    assert sync_world.one(
        "SELECT (SELECT count(*) FROM household_release),"
        " (SELECT count(*) FROM audit_event WHERE action = 'ledger.behind_phone')"
    ) == (released, released / 2)
    assert released > 0
    print(  # noqa: T201
        f"{LOCK_ORDER_SECONDS:.0f} seconds: {4 * rounds} records, {released} releases,"
        f" {covered} checkpoints, 0 deadlocks"
    )


def _come_back(world: SyncWorld, stop: threading.Event) -> int:
    """A phone sends without a session, signs in, and checks in. Gives the households released."""
    phone = world.sender(PHONES)
    receipt = world.app.state.receipt_signer.receipt(
        record_id=uuid.uuid4(), rev=1, payload_hash=EMPTY, ledger_no=1, ledger_epoch=1,
        server_time=datetime.now(UTC),
    )  # fmt: skip
    lost = {name: str(value) for name, value in dataclasses.asdict(receipt).items()}
    known = {"epoch": 1, "ledger_no": 0}
    released = 0
    while not stop.is_set():
        waiting = phone.records(2)
        phone.answers(*waiting, headers=phone.alone)
        answer = phone.check_in(
            held_listed=[
                {"record_id": str(one.record_id), "payload_hash": one.payload_hash}
                for one in waiting
            ],
            trim_due=[lost],
            markers=FIRST_MARKERS | {"status": known},
        )
        known = answer["status_marker"]
        released += [one["status"] for one in answer["statuses"]].count("released")
        world.set("markers_paused", value=False)
    return released


def _release_all(
    db: Session, member_id: uuid.UUID, device_id: uuid.UUID, listed: Sequence[Listed]
) -> None:
    """As S26 will do it after a sign-in."""
    release(
        db,
        [one.record_id for one in listed],
        held_for=["no_live_sign_in"],
        reason_code="signed_in_again",
        actor=Actor("member", id=member_id, device_id=device_id),
        device_id=device_id,
    )
