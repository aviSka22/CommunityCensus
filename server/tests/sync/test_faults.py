"""The switches of a test server: each spoils the answer as it says, and nothing that is stored."""

import base64
import json
import time
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from fastapi.testclient import TestClient
from tools.synthetic.format1_records import Record

from app.core.config import Settings, load_settings
from app.core.files import FileStore
from app.core.receipt_key import key_id_of
from app.main import create_app
from tests.conftest import STARTING_ENVIRONMENT, ErrorBodyCheck
from tests.databases import CensusDatabase
from tests.sync.conftest import Json, Sender, SyncWorld

ROOT = Path(__file__).parents[3]
FAULTS = "/v1/test/faults"
SOMEBODYS = "0b0f7c1e-6c1e-4a53-9d0b-6f1f3c1f7a10"
# What S08's route stores of a record. A switch may change none of it.
RECEIPT = """
    SELECT record_id, rev, payload_hash, ledger_no, ledger_epoch, server_time, key_id, signature
    FROM receipt_log ORDER BY ledger_no
"""


@pytest.fixture
def switched_on(database: CensusDatabase) -> Settings:
    return load_settings(
        {
            **STARTING_ENVIRONMENT,
            "DATABASE_URL_APP": database.app,
            "FAULT_SWITCHES_ENABLED": "true",
        }
    )


@pytest.fixture
def world(
    sync_world: SyncWorld, switched_on: Settings, file_store: FileStore
) -> Iterator[SyncWorld]:
    """The same register behind a server that can fail on purpose."""
    with TestClient(create_app(switched_on, file_store=file_store)) as client:
        sync_world.client = client
        yield sync_world


def switch(world: SyncWorld, *switches: Json) -> None:
    assert world.client.put(FAULTS, json={"switches": switches}).status_code == 204


def failed_check(receipt: Json, record: Record, public_key: bytes) -> str | None:
    """The first check of the phone that this receipt fails (sync-protocol.md section 5)."""
    if receipt["record_id"] != str(record.record_id):
        return "record_id"
    if (receipt["payload_hash"], receipt["rev"]) != (record.payload_hash, record.rev):
        return "payload_hash"
    if receipt["key_id"] != key_id_of(public_key):
        return "key_id"
    names = ("record_id", "rev", "payload_hash", "ledger_no", "ledger_epoch", "server_time")
    lines = ("census-receipt-v1", *(str(receipt[name]) for name in (*names, "key_id")))
    try:
        Ed25519PublicKey.from_public_bytes(public_key).verify(
            base64.b64decode(receipt["signature"]), "\n".join(lines).encode()
        )
    except InvalidSignature:
        return "signature"
    return None if receipt["ledger_epoch"] == 1 else "ledger_epoch"


def test_there_is_no_such_route_unless_it_is_switched_on(sync_world: SyncWorld) -> None:
    for answer in (
        sync_world.client.put(FAULTS, json={"switches": []}),
        sync_world.client.delete(FAULTS),
    ):
        assert answer.status_code == 404
    contract = json.loads((ROOT / "server/openapi/v1.json").read_text("utf-8"))
    assert [path for path in contract["paths"] if path.startswith("/v1/test")] == []


def test_a_switch_is_used_up_by_the_requests_of_every_process(
    world: SyncWorld, switched_on: Settings, file_store: FileStore
) -> None:
    sender = world.senders[0]
    (record,) = sender.records(1)
    switch(world, {"name": "busy", "count": 2})
    one = world.client
    said = []
    with TestClient(create_app(switched_on, file_store=file_store)) as another:
        for client in (another, one, another):
            world.client = client
            said += [answer["answer"] for answer in sender.answers(record)]
    assert said == ["try_later", "try_later", "received"]
    # One line for the act of setting them, and none for a request that used one up.
    assert one.delete(FAULTS).status_code == 204
    audited = "SELECT action, detail FROM audit_event WHERE action = 'test.faults_set' ORDER BY id"
    assert world.rows(audited) == [
        ("test.faults_set", {"switches": 1}),
        ("test.faults_set", {"switches": 0}),
    ]


def test_a_switch_can_be_for_one_phone(world: SyncWorld) -> None:
    unlucky, lucky = world.senders[:2]
    switch(world, {"name": "busy", "count": 1, "device_code": unlucky.phone.device_code})

    def said(sender: Sender) -> str:
        (answer,) = sender.answers(*sender.records(1))
        return str(answer["answer"])

    assert [said(lucky), said(unlucky), said(unlucky)] == ["received", "try_later", "received"]


def test_switches_that_are_set_replace_those_before(world: SyncWorld) -> None:
    sender = world.senders[0]
    switch(world, {"name": "http_500", "count": 9})
    switch(world, {"name": "delay", "count": 1, "delay_ms": 1})
    assert len(sender.answers(*sender.records(1))) == 1
    switch(world, {"name": "http_500", "count": 9})
    assert world.client.delete(FAULTS).status_code == 204
    assert len(sender.answers(*sender.records(1))) == 1


@pytest.mark.parametrize(
    ("name", "fails"),
    [
        ("wrong_receipt_id", "record_id"),
        ("wrong_receipt_hash", "payload_hash"),
        ("unknown_key", "key_id"),
        ("corrupt_signature", "signature"),
        ("old_epoch", "ledger_epoch"),
    ],
)
def test_a_spoiled_receipt_fails_one_check_and_the_stored_one_none(
    world: SyncWorld, name: str, fails: str
) -> None:
    sender = world.senders[0]
    records = sender.records(3)
    switch(world, {"name": name, "count": 1})
    spoiled = sender.answers(*records)
    stored = world.rows(RECEIPT)
    given = sender.answers(*records)

    def checked(answers: list[Json]) -> list[str | None]:
        return [
            failed_check(answer["receipt"], record, world.public_key)
            for answer, record in zip(answers, records, strict=True)
        ]

    assert [answer["answer"] for answer in spoiled] == ["received"] * 3
    assert checked(spoiled) == [fails] * 3
    assert [answer["answer"] for answer in given] == ["already_held"] * 3
    assert checked(given) == [None] * 3
    assert world.rows(RECEIPT) == stored
    assert [row[-1] for row in stored] == [answer["receipt"]["signature"] for answer in given]


@pytest.mark.parametrize("name", ["http_500", "fail_before_commit"])
def test_an_error_stores_nothing(
    world: SyncWorld, name: str, standard_error: ErrorBodyCheck
) -> None:
    sender = world.senders[0]
    records = sender.records(20)
    before = world.counts()
    switch(world, {"name": name, "count": 1})
    failed = sender.send(*records)
    after, audited = world.counts(), world.audited()
    assert (failed.status_code, standard_error(failed.json())["code"]) == (500, "internal_error")
    assert (after, audited) == (before, [])
    assert [answer["answer"] for answer in sender.answers(*records)] == ["received"] * 20


def test_a_busy_server_stores_nothing_and_says_when_to_come_back(world: SyncWorld) -> None:
    sender = world.senders[0]
    before = world.counts()
    switch(world, {"name": "busy", "count": 1})
    answers = sender.answers(*sender.records(2))
    wait = {"answer": "try_later", "reason": "busy", "retry_after_seconds": 30}
    assert [answer | wait for answer in answers] == answers
    assert (world.counts(), world.audited()) == (before, [])


@pytest.mark.parametrize(
    ("reason", "wait"),
    [("busy", 30), ("hash_mismatch", None), ("sign_in", None), ("too_large", None)],
)
def test_single_records_can_be_refused_while_the_others_are_taken(
    world: SyncWorld, reason: str, wait: int | None
) -> None:
    sender = world.senders[0]
    records = sender.records(20)
    refused = [str(records[number].record_id) for number in (4, 11)]
    switch(world, {"name": "item_try_later", "count": 1, "record_ids": refused, "reason": reason})
    answers = sender.answers(*records)
    said = {answer["record_id"]: answer for answer in answers if answer["answer"] != "received"}
    later: Json = {"answer": "try_later", "reason": reason}
    if wait is not None:
        later["retry_after_seconds"] = wait
    assert said == {record_id: {"record_id": record_id, **later} for record_id in refused}
    assert world.counts()["submission"] == 18
    again = [answer["answer"] for answer in sender.answers(*records)]
    assert (again.count("already_held"), again[4], again[11]) == (18, "received", "received")


def test_a_request_without_the_refused_record_is_not_counted(world: SyncWorld) -> None:
    sender = world.senders[0]
    refused, other = sender.records(2)
    ids = [str(refused.record_id)]
    switch(world, {"name": "item_try_later", "count": 2, "record_ids": ids, "reason": "too_large"})

    def said(*records: Record) -> list[str]:
        return [answer["answer"] for answer in sender.answers(*records)]

    assert said(refused) == ["try_later"]
    assert said(other) == ["received"]
    assert said(other, refused) == ["already_held", "try_later"]
    assert said(refused) == ["received"]


def test_a_reply_that_is_lost_leaves_every_record_stored(world: SyncWorld) -> None:
    sender = world.senders[0]
    records = sender.records(20)
    switch(world, {"name": "drop_reply_after_commit", "count": 1})
    lost = sender.send(*records)
    assert (lost.content, int(lost.headers["Content-Length"]) > 0) == (b"", True)
    assert world.counts()["submission"] == 20
    assert [answer["answer"] for answer in sender.answers(*records)] == ["already_held"] * 20


def test_a_reply_that_breaks_off_after_seven_answers(world: SyncWorld) -> None:
    sender = world.senders[0]
    records = sender.records(20)
    switch(world, {"name": "cut_after_answers", "count": 1, "after_answers": 7})
    cut = sender.send(*records)
    assert len(cut.content) < int(cut.headers["Content-Length"])
    with pytest.raises(json.JSONDecodeError):
        cut.json()
    # What did come is whole up to there.
    came: dict[str, Any] = json.loads(cut.text + "]}")
    assert [item["record_id"] for item in came["items"]] == [
        str(record.record_id) for record in records[:7]
    ]
    assert world.counts()["submission"] == 7
    answers = [answer["answer"] for answer in sender.answers(*records)]
    assert answers == ["already_held"] * 7 + ["received"] * 13


def test_a_check_in_can_hear_the_time_of_a_later_day(world: SyncWorld) -> None:
    """So a phone trims after its seven days, and nobody waits for them (S17)."""
    phone, other = world.senders[:2]
    due = [answer["receipt"] for answer in phone.answers(*phone.records(1))]
    code = phone.phone.device_code
    ahead = {"name": "server_time_offset_days", "count": 2, "days": 7, "device_code": code}
    switch(world, ahead, {"name": "busy", "count": 1})

    def days_ahead(sender: Sender, **report: Any) -> int:  # noqa: ANN401
        """The signed list of an answer always tells the same time as the answer."""
        answer = sender.check_in(**report)
        for held in [answer["held"]] if report else []:
            records = [f"{one['record_id']} {one['payload_hash']}" for one in held["records"]]
            assert len(records) == 1
            assert held["server_time"] == answer["server_time"]
            assert world.signed(
                held, "census-held-v1", held["server_time"], *records, held["key_id"]
            )
        told = datetime.fromisoformat(answer["server_time"])
        return round((told - datetime.now(UTC)) / timedelta(days=1))

    assert days_ahead(other) == 0
    assert days_ahead(phone, trim_due=due) == 7
    # A request with households uses up none of these, and a check-in none of the others.
    assert [phone.answers(phone.record(1))[0]["answer"] for _ in range(2)] == [
        "try_later", "received"
    ]  # fmt: skip
    assert days_ahead(phone) == 7
    assert days_ahead(phone, trim_due=due) == 0
    # What is stored has the true time.
    assert world.one("SELECT max(received_at) < now() + interval '1 day' FROM device_report") == (
        True,
    )


def test_an_answer_can_wait(world: SyncWorld) -> None:
    sender = world.senders[0]
    switch(world, {"name": "delay", "count": 1, "delay_ms": 300})
    started = time.monotonic()
    assert [answer["answer"] for answer in sender.answers(*sender.records(1))] == ["received"]
    assert time.monotonic() - started >= 0.3


@pytest.mark.parametrize(
    "wrong",
    [
        {"name": "no_such_fault", "count": 1},
        {"name": "busy", "count": 0},
        {"name": "busy"},
        {"name": "busy", "count": 1, "after_answers": 7},
        {"name": "cut_after_answers", "count": 1},
        {"name": "delay", "count": 1},
        {"name": "item_try_later", "count": 1, "reason": "busy"},
        {"name": "item_try_later", "count": 1, "record_ids": [], "reason": "busy"},
        {"name": "item_try_later", "count": 1, "record_ids": [SOMEBODYS]},
        {"name": "item_try_later", "count": 1, "record_ids": [SOMEBODYS], "reason": "not_yet"},
        {"name": "busy", "count": 1, "reason": "busy"},
        {"name": "server_time_offset_days", "count": 1},
        {"name": "server_time_offset_days", "count": 1, "days": 0},
        {"name": "busy", "count": 1, "days": 7},
    ],
)
def test_a_switch_that_says_nothing_is_refused(
    world: SyncWorld, wrong: Json, standard_error: ErrorBodyCheck
) -> None:
    refused = world.client.put(FAULTS, json={"switches": [wrong]})
    assert (refused.status_code, standard_error(refused.json())["code"]) == (
        422,
        "invalid_request",
    )
