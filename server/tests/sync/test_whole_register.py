"""What the flows on the phones ask of the server at their end: `whole` of tools/fault-injection.

It runs as a program of its own, with the settings of the server, as `tools/phone/job-server ask`
starts it.
"""

import json
import subprocess
import sys
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

import psycopg
import pytest
from pydantic import SecretStr
from tools.synthetic.format1_records import Record

from app.modules.sync.receipts import ReceiptSigner
from tests.conftest import STARTING_ENVIRONMENT, system_environment
from tests.sync.conftest import Sender, SyncWorld

ROOT = Path(__file__).parents[3]
FIRST = "record_id = (SELECT min(record_id::text)::uuid FROM submission)"
FIRST_HOUSEHOLD = "id = (SELECT min(id::text)::uuid FROM household)"


def ask(world: SyncWorld, **question: Any) -> dict[str, Any]:  # noqa: ANN401
    done = subprocess.run(
        [sys.executable, ROOT / "tools/fault-injection/compare"],
        input=json.dumps(question) + "\n",
        env={
            **system_environment(),
            "PYTHONPATH": str(ROOT / "server"),
            "ENVIRONMENT": "test",
            "DATABASE_URL_APP": world.database.app,
            "RECEIPT_SIGNING_KEY": STARTING_ENVIRONMENT["RECEIPT_SIGNING_KEY"],
        },
        capture_output=True,
        text=True,
        check=True,
    )
    answer: dict[str, Any] = json.loads(done.stdout)
    return answer


def whole(world: SyncWorld) -> dict[str, Any]:
    return ask(world, ask="whole")


def signed_for(receipt: dict[str, Any], epoch: int) -> dict[str, Any]:
    """The same receipt under another epoch, by the key of the server."""
    said = {name: receipt[name] for name in ("rev", "payload_hash", "ledger_no")}
    signer = ReceiptSigner(SecretStr(STARTING_ENVIRONMENT["RECEIPT_SIGNING_KEY"]))
    signed = signer.receipt(
        **said,
        record_id=uuid.UUID(receipt["record_id"]),
        ledger_epoch=epoch,
        server_time=datetime.fromisoformat(receipt["server_time"]),
    )
    return receipt | {"ledger_epoch": epoch, "signature": signed.signature}


def test_the_whole_register_is_counted_and_right(sync_world: SyncWorld) -> None:
    assert whole(sync_world) == {"stored": 0, "held": 0, "last": 0, "problems": []}
    one, other = sync_world.senders[:2]
    records = one.records(3)
    one.answers(*records)
    one.answers(*records)
    other.answers(*other.records(2))
    nowhere = {"location": {"reason": "no_reading"}, "flags": ["location_missing", "head_under_18"]}
    other.answers(other.record(2, **nowhere), other.record(3, format=2))
    assert whole(sync_world) == {"stored": 7, "held": 1, "last": 7, "problems": []}


@pytest.mark.parametrize(
    ("forged", "said"),
    [
        (f"DELETE FROM receipt_log WHERE {FIRST}", ["stands 0 times in receipts"]),
        (
            (
                f"UPDATE receipt_log SET signature = (SELECT max(signature) FROM receipt_log l"
                f" WHERE l.signature <> receipt_log.signature) WHERE {FIRST}"
            ),
            ["has a receipt that this server did not sign"],
        ),
        (
            f"UPDATE receipt_log SET ledger_no = ledger_no + 1000 WHERE {FIRST}",
            ["has a receipt that this server did not sign"],
        ),
        (
            (
                "UPDATE submission SET payload = payload || ' '::bytea,"
                f" payload_hash = encode(sha256(payload || ' '::bytea), 'hex') WHERE {FIRST}"
            ),
            ["has a receipt for other bytes", "does not hold its submission"],
        ),
        (
            "UPDATE ledger_entry SET entry_hash = previous_hash WHERE ledger_no = 1",
            ["the ledger is broken at number 1"],
        ),
        *(
            (
                f"UPDATE household SET {change} WHERE {FIRST_HOUSEHOLD}",
                [f"has another {name} in the register than in its bytes"],
            )
            for name, change in (
                ("member_id", "collected_by = device_id"),
                ("consent_at", "consent_at = consent_at + interval '1 second'"),
                ("consent_notice_version", "consent_notice_version = 2"),
                ("consent_contact", "consent_contact = NOT consent_contact"),
                ("respondent", "respondent_person_id = id"),
                ("lat_ud", "location = ST_Translate(location, 0, -0.000001)"),
                ("lon_ud", "location = ST_Translate(location, 0.000001, 0)"),
                ("location_accuracy", "location_accuracy = location_accuracy + 1"),
                ("location_at", "location_at = location_at - interval '1 second'"),
                ("location_reason", "location_reason = 'no_reading'"),
                ("flags", "flags = '{location_missing}'"),
            )
        ),
    ],
)
def test_it_says_what_was_changed(sync_world: SyncWorld, forged: str, said: list[str]) -> None:
    sender = sync_world.senders[0]
    sender.answers(*sender.records(3))
    with psycopg.connect(sync_world.database.admin) as admin:
        admin.execute("SET session_replication_role = replica")
        assert admin.execute(forged.encode()).rowcount == 1
    answer = whole(sync_world)
    assert answer["stored"] == 3
    assert len(answer["problems"]) == len(said)
    for problem, end in zip(answer["problems"], said, strict=True):
        assert problem.endswith(end)


def test_a_member_may_have_had_the_id_that_is_in_the_bytes(sync_world: SyncWorld) -> None:
    """Whom a restore has lost gets another ID, and keeps the one of the phone beside it (S17)."""
    phone, member = sync_world.senders[0], sync_world.senders[1].phone.member_id
    phone.answers(*phone.records(1))
    sync_world.without_guards("UPDATE household SET collected_by = %(member)s", member=member)
    (problem,) = whole(sync_world)["problems"]
    assert problem.endswith("has another member_id in the register than in its bytes")
    earlier = {"earlier": phone.phone.member_id, "member": member}
    sync_world.without_guards(
        "UPDATE member SET former_ids = ARRAY[CAST(%(earlier)s AS uuid)] WHERE id = %(member)s",
        **earlier,
    )
    assert whole(sync_world)["problems"] == []


def on_phone(record: Record, receipt: dict[str, Any], **changes: object) -> dict[str, Any]:
    """A household as it stands on a phone."""
    return {
        "id": str(record.record_id), "state": "received", "hold_reason": None,
        "revisions": {str(record.rev): record.payload_hash}, "receipt": receipt,
    } | changes  # fmt: skip


def problems_of(sender: Sender, *households: dict[str, Any]) -> list[str]:
    """What is wrong with a phone that holds these."""
    device_id = str(sender.phone.device_id)
    asked = ask(sender.world, ask="compare", device_id=device_id, records=households)
    return list(asked["problems"])


def test_what_a_copy_has_secured_and_what_was_let_go(sync_world: SyncWorld) -> None:
    """Secured it still has its bytes. Of a trimmed one only the receipt says which they were."""
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    (answer,) = sender.answers(record, headers=sender.alone)
    receipt, held = answer["receipt"], {"hold_reason": "no_live_sign_in"}
    other = receipt | {"payload_hash": "ab" * 32}

    def problems(receipt: dict[str, Any] | None, **changes: object) -> list[str]:
        found = problems_of(sender, on_phone(record, receipt or {}, **held | changes))
        return [one.removeprefix(f"{record.record_id} ") for one in found]

    for state in ("held", "secured"):
        assert problems(receipt, state=state) == []
        assert problems(receipt, state=state, revisions={}) == ["has other bytes on the server"]
    assert problems(receipt, state="trimmed", revisions={}) == []
    assert problems(other, state="trimmed", revisions={}) == [
        "has other bytes on the server", "has another receipt than the server gave",
    ]  # fmt: skip
    # The word of the server stays, whatever becomes of the bytes.
    for state in ("secured", "trimmed", "received"):
        assert f"is {state} and the server said held" in problems(
            receipt, state=state, hold_reason=None
        )


def test_a_household_that_is_released_and_whose_phone_hears_of_it(sync_world: SyncWorld) -> None:
    """Only then does it count as received there. The question of the harness releases it (S17)."""
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    (answer,) = sender.answers(record, headers=sender.alone)
    before = on_phone(record, answer["receipt"], state="held", hold_reason="no_live_sign_in")
    after = on_phone(record, answer["receipt"])
    too_early = [f"{record.record_id} is received and the server said held"]
    assert (problems_of(sender, before), problems_of(sender, after)) == ([], too_early)
    for released in (1, 0):
        asked = ask(sync_world, ask="release", record_id=str(record.record_id))
        assert asked == {"released": released}
    assert (problems_of(sender, before), problems_of(sender, after)) == ([], [])


def test_a_household_that_was_let_go_and_is_not_there(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    lost = on_phone(sender.record(0), {}, state="trimmed", revisions={})
    assert problems_of(sender, lost) == [f"{lost['id']} is trimmed and not on the server"]


def test_a_receipt_that_is_signed_again_is_good_where_it_is_due(sync_world: SyncWorld) -> None:
    """After a later copy that followed an earlier one, and only for what was between them (S17)."""
    phone = sync_world.senders[0]
    records = phone.records(3)
    first = [answer["receipt"] for answer in phone.answers(*records)]

    def problems(*receipts: dict[str, Any]) -> list[str]:
        pairs = zip(records, receipts, strict=True)
        return problems_of(phone, *(on_phone(record, receipt) for record, receipt in pairs))

    assert problems(*first) == []
    sync_world.raise_epoch(floor=2)
    sync_world.raise_epoch(floor=2)
    again = [answer["receipt"] for answer in phone.answers(*records)]
    assert [receipt["ledger_epoch"] for receipt in again] == [1, 1, 3]
    # One phone has heard of the restores, and another has not yet.
    assert problems(*again) == problems(*first) == []
    assert signed_for(first[2], 3) == again[2]
    # One that nobody gave is found, though the server's own key has signed it: the third entry was
    # not in the server in epoch 2, there is no epoch 4, and below both floors none is due.
    for number, never in ((2, 2), (2, 4), (0, 3)):
        given = again.copy()
        given[number] = signed_for(again[number], never)
        assert problems(*given) == [
            f"{records[number].record_id} has another receipt than the server gave"
        ]
    # A restore since, of a copy from after the third receipt, leaves it as it is.
    sync_world.raise_epoch(floor=3)
    assert problems(*again) == []
    # After a loss that nobody told none is good any more but one that is signed since.
    sync_world.raise_epoch(floor=0)
    assert problems(*again) == [f"{records[2].record_id} has another receipt than the server gave"]
    anew = [answer["receipt"] for answer in phone.answers(*records)]
    assert [receipt["ledger_epoch"] for receipt in anew] == [5, 5, 5]
    assert problems(*anew) == []


_READING = {
    "lat_ud": 12_971_600, "lon_ud": 77_594_600, "accuracy_m": 9, "at": "2027-03-08T05:41:10Z",
}  # fmt: skip
_YEARS_LATER = "2031-01-01T00:00:00Z"
_LARGEST = 2**31 - 1
# None of these fits together, or comes from Karnataka, or from a form that anybody loaded.
STRANGE_VISITS: list[dict[str, Any]] = [
    {"location": _READING, "flags": ["location_missing"]},
    {"location": _READING, "at_home": "no"},
    {"location": {"reason": "met_elsewhere"}, "at_home": "yes"},
    {"location": {"reason": "rule_off"}, "flags": ["location_missing"]},
    {"location": {**_READING, "lat_ud": 64_000_000}},
    {"location": {**_READING, "accuracy_m": _LARGEST}},
    {"location": {**_READING, "at": _YEARS_LATER}},
    {"consent": {"at": _YEARS_LATER, "notice_version": 1}},
    {"consent": {"at": "2027-03-08T05:40:12Z", "notice_version": _LARGEST}},
    {"flags": ["mobile_on_phone", "a_flag_of_a_later_app"]},
]


def test_a_household_is_counted_whatever_was_said_about_the_visit(sync_world: SyncWorld) -> None:
    """The server judges none of it. The register repeats it, and the family counts."""
    sender = sync_world.senders[0]
    records = [sender.record(number, **said) for number, said in enumerate(STRANGE_VISITS)]
    assert {answer["answer"] for answer in sender.answers(*records)} == {"received"}
    n = len(records)
    assert whole(sync_world) == {"stored": n, "held": 0, "last": n, "problems": []}


def test_a_held_household_is_compared_as_well(sync_world: SyncWorld) -> None:
    """It came without a sign-in. Once it is released it counts, as it stands in the register."""
    sender = sync_world.senders[0]
    (answer,) = sender.answers(sender.record(0), headers=sender.alone)
    assert (answer["answer"], answer["reason"]) == ("held", "no_live_sign_in")
    assert whole(sync_world) == {"stored": 1, "held": 1, "last": 1, "problems": []}
    sync_world.as_admin("UPDATE household SET location_accuracy = location_accuracy + 1")
    (problem,) = whole(sync_world)["problems"]
    assert problem.endswith("has another location_accuracy in the register than in its bytes")
