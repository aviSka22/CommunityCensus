"""A later copy is restored after an earlier one of the same epoch (S17, PA-25).

The first of the two restores put a floor below what the second one brought back. So a phone that
heard of both does not believe the receipts from before for it, and sends those households again.
Only then a receipt is signed again. ``../../../tools/fault-injection/suite/restores.test.ts`` goes
through it with two real copies.
"""

import base64
import json
import uuid
from typing import Any

import pytest
from tools.synthetic.format1_records import Record

from tests.sync.conftest import FIRST_MARKERS, Json, Sender, SyncWorld, lose_after
from tests.sync.offsite import Copies, markers, paused, settings_of

# Where the ledger is what the later copy held: four entries of epoch 1. The earlier one ended at 2.
EARLIER, LATER = 2, 4
WRITTEN_IN = (
    "submission", "ledger_entry", "ledger_head", "receipt_log", "household", "household_version",
    "person", "person_version", "resend_instruction", "audit_event", "config",
)  # fmt: skip


def believes(told: list[Json], receipt: Json) -> bool:
    """The rule of a phone that has heard these instructions (sync-protocol.md, section 5)."""
    epoch = max([1, *(one["ledger_epoch"] for one in told)])
    later = [one for one in told if one["ledger_epoch"] > receipt["ledger_epoch"]]
    return receipt["ledger_epoch"] <= epoch and all(
        receipt["ledger_no"] <= one["floor"] for one in later
    )


def receipts(sender: Sender, *records: Record) -> list[Json]:
    return [answer["receipt"] for answer in sender.answers(*records)]


def all_rows(world: SyncWorld) -> dict[str, list[Any]]:
    """Every byte that an arrival, a raise or an alarm could write."""
    return {
        table: [row for (row,) in world.rows(f"SELECT CAST(t AS text) FROM {table} t ORDER BY 1")]
        for table in WRITTEN_IN
    }


@pytest.fixture
def sent(sync_world: SyncWorld) -> list[Record]:
    """Of the first phone, in the ledger under the numbers 1 to 4."""
    return sync_world.senders[0].records(LATER)


@pytest.fixture
def first(sync_world: SyncWorld, sent: list[Record]) -> list[Json]:
    """The receipts that the server gave for them, before both restores."""
    given = receipts(sync_world.senders[0], *sent)
    sync_world.raise_epoch(floor=EARLIER)
    sync_world.raise_epoch(floor=LATER)
    return given


def test_what_only_the_later_copy_held_is_signed_for_again(
    sync_world: SyncWorld, sent: list[Record], first: list[Json]
) -> None:
    phone = sync_world.senders[0]
    told = phone.check_in()["resend"]
    assert [(one["ledger_epoch"], one["floor"]) for one in told] == [(2, EARLIER), (3, LATER)]
    assert [believes(told, receipt) for receipt in first] == [True, True, False, False]

    before = all_rows(sync_world)
    answers = phone.answers(*sent)
    again = [answer["receipt"] for answer in answers]
    assert {(one["answer"], one["original_answer"]) for one in answers} == {
        ("already_held", "received")
    }
    # The same number, bytes and time, in the ledger as it is now.
    signed_again = {"ledger_epoch": 3, "signature": None}
    assert [json.dumps(receipt) for receipt in again[:2]] == [json.dumps(one) for one in first[:2]]
    assert [receipt | {"signature": None} for receipt in again[2:]] == [
        receipt | signed_again for receipt in first[2:]
    ]
    assert all(
        sync_world.signs_for(answer, record) for answer, record in zip(answers, sent, strict=True)
    )
    assert [believes(told, receipt) for receipt in again] == [True] * LATER

    # It is worked out for the answer, and the same each time.
    assert receipts(phone, *sent) == again
    assert all_rows(sync_world) == before


@pytest.mark.parametrize("floors", [[], [3], [4, 3], [3, 4], [1000]])
def test_else_it_is_the_stored_receipt(
    sync_world: SyncWorld, sent: list[Record], floors: list[int]
) -> None:
    """No restore, or none that ended before the third entry. The server has another key since, so
    one that it signed once more would show it."""
    phone, third = sync_world.senders[0], sent[2]
    of_that_time = {"key_id": "0123456789abcdef", "signature": base64.b64encode(bytes(64)).decode()}
    first = receipts(phone, *sent)[2] | of_that_time
    sync_world.without_guards(
        "UPDATE receipt_log SET key_id = %(key_id)s, signature = %(signature)s", **of_that_time
    )
    for floor in floors:
        sync_world.raise_epoch(floor=floor)
    assert first["ledger_no"] == 3
    assert [json.dumps(receipt) for receipt in receipts(phone, third)] == [json.dumps(first)]


def test_what_came_after_the_restore_keeps_its_receipt(sync_world: SyncWorld) -> None:
    """Its number is above the floor of the epoch in which it came, and that means nothing."""
    phone = sync_world.senders[0]
    phone.answers(*phone.records(1))
    sync_world.raise_epoch(floor=1)
    (since,) = phone.records(1)
    (first,) = receipts(phone, since)
    assert (first["ledger_epoch"], first["ledger_no"]) == (2, 2)
    assert receipts(phone, since) == [first]
    sync_world.raise_epoch(floor=2)
    assert receipts(phone, since) == [first]


@pytest.mark.parametrize(
    "damage",
    [
        "DELETE FROM submission WHERE ledger_no = 3",
        "UPDATE submission SET payload_hash = repeat('ab', 32) WHERE ledger_no = 3",
        "UPDATE submission SET record_id = gen_random_uuid() WHERE ledger_no = 3",
        "DELETE FROM ledger_entry WHERE ledger_no = 3",
        "UPDATE ledger_entry SET content_hash = repeat('ab', 32) WHERE ledger_no = 3",
        "UPDATE ledger_entry SET subject_id = gen_random_uuid() WHERE ledger_no = 3",
        "UPDATE ledger_entry SET event_type = 'household.released' WHERE ledger_no = 3",
    ],
)
def test_nothing_is_signed_for_that_this_ledger_does_not_hold(
    sync_world: SyncWorld, sent: list[Record], first: list[Json], damage: str
) -> None:
    """The phone goes on not believing the stored one, and keeps the household."""
    sync_world.without_guards(
        "ALTER TABLE submission DROP CONSTRAINT submission_bytes_match_hash", damage
    )
    third, fourth = receipts(sync_world.senders[0], sent[2], sent[3])
    assert third == first[2]
    assert fourth["ledger_epoch"] == 3


def test_a_phone_does_not_say_what_is_signed(
    sync_world: SyncWorld, sent: list[Record], first: list[Json]
) -> None:
    """Whatever it sends under this ID, the receipt is over the bytes that the server holds."""
    phone, stranger = sync_world.senders[:2]
    changed = phone.record(2, rev=2, at_home="no")
    assert changed.record_id == sent[2].record_id
    over_the_stored = first[2] | {"ledger_epoch": 3, "signature": None}
    for sender, record in ((phone, changed), (stranger, sent[2])):
        (answer,) = sender.answers(record)
        assert answer["receipt"] | {"signature": None} == over_the_stored
        assert sync_world.signs_for(answer, sent[2])


def test_a_marker_covers_it_and_a_lost_one_is_found(
    sync_world: SyncWorld, sent: list[Record], first: list[Json]
) -> None:
    """The phone may let go of it like of any other, and it proves a loss like any other."""
    phone = sync_world.senders[0]
    again = receipts(phone, *sent)
    copies = Copies(sync_world.engine, settings_of(sync_world.database))
    copies.make()
    copies.publish()
    assert markers(copies.engine) == [(3, LATER, "standin")]

    heard = FIRST_MARKERS | {"ledger_epoch": 3}
    answer = phone.check_in(markers=heard, trim_due=again)
    assert answer["secured"]["secured_up_to"] == LATER
    assert sorted(one["record_id"] for one in answer["held"]["records"]) == sorted(
        str(record.record_id) for record in sent
    )
    assert not paused(copies.engine)

    lose_after(sync_world.database, 3)
    answer = phone.check_in(markers=heard, trim_due=[again[3]])
    assert answer["held"]["records"] == []
    assert paused(copies.engine)
    assert sync_world.rows(
        "SELECT subject_id, detail FROM audit_event WHERE action = 'ledger.behind_phone'"
    ) == [(uuid.UUID(first[3]["record_id"]), {"ledger_no": 4, "ledger_epoch": 3})]
