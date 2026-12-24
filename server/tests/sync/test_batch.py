"""What becomes of each record of a batch (sync-protocol.md section 4)."""

import base64
import dataclasses
import hashlib
import json
import secrets
import uuid
from datetime import datetime

import pytest
from pydantic import SecretStr
from tools.synthetic.format1_records import Record

from app.core.db import transaction
from app.core.routes.declaration import declaration_of
from app.modules.ledger import verify_chain
from app.modules.sync import erasure_hook, routes
from app.modules.sync.receipts import Receipt, ReceiptSigner
from tests.sync.conftest import STORED_IN, Json, Sender, SyncWorld

NOTHING = dict.fromkeys(STORED_IN, 0)


def carrying(record: Record, payload: bytes) -> Record:
    """The same record with other bytes, and their true hash."""
    return dataclasses.replace(
        record, payload=payload, payload_hash=hashlib.sha256(payload).hexdigest()
    )


def test_a_good_record_is_stored_once_and_signed_for(sync_world: SyncWorld) -> None:
    """Its second revision, after a restore: a 1 that stands anywhere by habit would be wrong."""
    sender = sync_world.senders[0]
    record = sender.record(0, rev=2)
    sync_world.as_admin("UPDATE ledger_head SET last_no = last_no + 1, epoch = 3")
    persons = len(json.loads(record.payload)["persons"])
    (answer,) = sender.answers(record)

    assert (answer["answer"], set(answer)) == ("received", {"record_id", "answer", "receipt"})
    assert sync_world.signs_for(answer, record)
    assert sync_world.counts() == {
        **dict.fromkeys(STORED_IN, 1), "person": persons, "person_version": persons
    }  # fmt: skip
    receipt = answer["receipt"]
    at = datetime.fromisoformat(receipt["server_time"])
    who = (sender.phone.member_id, sender.phone.device_id)
    assert sync_world.one(
        "SELECT record_id, rev, payload, payload_hash, member_id, device_id, form_version,"
        " received_at, ledger_no, auth_mode, arrival_hold_reason, erased FROM submission"
    ) == (
        record.record_id, 2, record.payload, record.payload_hash, *who, 1, at,
        receipt["ledger_no"], "session", None, False,
    )  # fmt: skip
    assert (receipt["rev"], receipt["ledger_epoch"]) == (2, 3)
    assert sync_world.one(
        "SELECT ledger_no, epoch, event_type, subject_id, content_hash, actor_type, actor_id, at"
        " FROM ledger_entry"
    ) == (
        receipt["ledger_no"], 3, "submission.received", record.record_id, record.payload_hash,
        "member", sender.phone.member_id, at,
    )  # fmt: skip
    assert sync_world.one(
        "SELECT signature, answer, hold_reason, member_id, device_id FROM receipt_log"
    ) == (receipt["signature"], "received", None, *who)
    assert sync_world.one(
        "SELECT status, hold_reason, version, collected_by, device_id, received_at, ledger_no"
        " FROM household"
    ) == ("active", None, 1, *who, at, receipt["ledger_no"])
    assert sync_world.audited() == []


def test_the_register_holds_the_consent_record_that_the_bytes_hold(sync_world: SyncWorld) -> None:
    """PostgreSQL reads the stored bytes by itself here, without the reader of the projector."""
    sender = sync_world.senders[0]
    records = [
        sender.record(
            number,
            consent={"at": f"2027-03-{number + 1:02}T05:40:12Z", "notice_version": number + 1},
        )
        for number in range(19)
    ]
    # A grown-up answers for the children too, and there is one consent for all of them (Part 9).
    ages = {uuid.uuid4(): age for age in (41, 7, 16)}
    grown_up, *_ = ages
    said = json.loads(sender.record(19).payload)["answers"]
    records.append(
        sender.record(
            19,
            answers={**said, "respondent": str(grown_up)},
            persons=[{"id": str(key), "answers": {"birth": {"age": ages[key]}}} for key in ages],
        )
    )
    assert [answer["answer"] for answer in sender.answers(*records)] == ["received"] * 20

    same = sync_world.rows("""
        SELECT said ->> 'record_id', consent_contact
        FROM household h JOIN submission s ON s.record_id = h.id,
            LATERAL CAST(convert_from(s.payload, 'UTF8') AS jsonb) AS said
        WHERE consent_at = CAST(said #>> '{consent,at}' AS timestamptz)
            AND consent_notice_version = CAST(said #>> '{consent,notice_version}' AS integer)
            AND consent_contact = (said #>> '{answers,consent_contact}' = 'yes')
            AND respondent_person_id = CAST(said #>> '{answers,respondent}' AS uuid)
            AND collected_by = CAST(said ->> 'member_id' AS uuid)
    """)
    assert {key for key, _ in same} == {str(record.record_id) for record in records}
    assert {contact for _, contact in same} == {True, False}
    assert sync_world.rows(
        "SELECT p.age_stated, p.id = h.respondent_person_id FROM household h"
        " JOIN person p ON p.household_id = h.id WHERE h.id = :id ORDER BY p.position",
        id=records[-1].record_id,
    ) == [(41, True), (7, False), (16, False)]


def test_the_register_holds_the_location_that_the_bytes_hold(sync_world: SyncWorld) -> None:
    """The reading, or why there is none, and the flags. PostgreSQL reads the bytes here too."""
    sender = sync_world.senders[0]
    farthest = {"lat_ud": -90_000_000, "lon_ud": 180_000_000, "accuracy_m": 0}
    records = [
        *(sender.record(number) for number in range(3)),
        sender.record(3, location={**farthest, "at": "2027-03-08T23:59:59Z"}),
    ]
    reasons = ("rule_off", "no_reading", "met_elsewhere", "permission_refused", "entered_later")
    records += [
        sender.record(4 + number, location={"reason": reason})
        for number, reason in enumerate(reasons)
    ]
    # Under the rule Required the collector says why, and the record is flagged.
    records.append(
        sender.record(
            9, location={"reason": "no_signal_indoors"}, flags=["age_order", "location_missing"]
        )
    )
    assert {answer["answer"] for answer in sender.answers(*records)} == {"received"}

    same = sync_world.rows("""
        SELECT said ->> 'record_id', location_reason, flags
        FROM household h JOIN submission s ON s.record_id = h.id,
            LATERAL CAST(convert_from(s.payload, 'UTF8') AS jsonb) AS said
        WHERE (CAST(round(ST_Y(location) * 1000000) AS integer),
               CAST(round(ST_X(location) * 1000000) AS integer), location_accuracy, location_at,
               location_reason)
            IS NOT DISTINCT FROM
              (CAST(said #>> '{location,lat_ud}' AS integer),
               CAST(said #>> '{location,lon_ud}' AS integer),
               CAST(said #>> '{location,accuracy_m}' AS integer),
               CAST(said #>> '{location,at}' AS timestamptz), said #>> '{location,reason}')
            AND to_jsonb(flags) = said -> 'flags'
        ORDER BY said ->> 'saved_at'
    """)
    assert [key for key, _, _ in same] == [str(record.record_id) for record in records]
    assert [reason for _, reason, _ in same] == [None] * 4 + [*reasons, "no_signal_indoors"]
    assert [flags for _, _, flags in same] == [[]] * 9 + [["age_order", "location_missing"]]


def test_a_repeated_batch_gets_the_very_same_receipts(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    records = sender.records(20)
    first = sender.answers(*records)
    before = sync_world.counts()
    again = sender.answers(*records)

    assert before["submission"] == 20
    assert [answer["answer"] for answer in first] == ["received"] * 20
    assert [(answer["answer"], answer["original_answer"]) for answer in again] == [
        ("already_held", "received")
    ] * 20
    same = [json.dumps(one["receipt"]) == json.dumps(two["receipt"])
            for one, two in zip(first, again, strict=True)]  # fmt: skip
    assert same == [True] * 20
    assert sync_world.counts() == before
    assert sync_world.audited() == []


def test_a_new_signing_key_changes_no_receipt_that_was_given(
    sync_world: SyncWorld, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A repeat gets what is written down. With the old key a second signing would look the same."""
    sender = sync_world.senders[0]
    before, after = sender.records(2)
    (first,) = sender.answers(before)
    spare = SecretStr(base64.b64encode(secrets.token_bytes(32)).decode())
    monkeypatch.setattr(sync_world.app.state, "receipt_signer", ReceiptSigner(spare))
    again, new = sender.answers(before, after)
    assert again["receipt"] == first["receipt"]
    assert sync_world.signs_for(again, before)
    assert new["receipt"]["key_id"] != first["receipt"]["key_id"]


def test_a_lost_reply_costs_nothing(sync_world: SyncWorld, monkeypatch: pytest.MonkeyPatch) -> None:
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    with monkeypatch.context() as cut:
        cut.setattr(routes, "_reply", lambda _answers: 1 / 0)
        assert sender.send(record).status_code == 500
    (stored,) = sync_world.one("SELECT signature FROM receipt_log")
    (answer,) = sender.answers(record)
    assert (answer["answer"], answer["receipt"]["signature"]) == ("already_held", stored)
    assert sync_world.signs_for(answer, record)
    assert sync_world.counts()["submission"] == 1


def test_the_first_copy_stands_and_what_is_odd_about_the_next_is_told(
    sync_world: SyncWorld,
) -> None:
    sender, stranger = sync_world.senders[:2]
    first = sender.record(0, rev=2)
    (answer,) = sender.answers(first)
    later = sender.record(0, rev=3, at_home="no")
    earlier = sender.record(0, rev=1)
    other = sender.record(0, rev=2, at_home="no")

    def alarms_after(*records: Record, by: Sender = sender) -> list[object]:
        before = len(sync_world.audited())
        for record in records:
            (again,) = by.answers(record)
            assert again["answer"] == "already_held"
            assert again["receipt"] == answer["receipt"]
        return [row[:3] for row in sync_world.audited()[before:]]

    assert alarms_after(first, later) == []
    assert alarms_after(earlier) == [("sync.already_held_alert", "ok", "lower_revision")]
    assert alarms_after(other) == [("sync.already_held_alert", "ok", "other_content")]
    assert alarms_after(first, by=stranger) == [("sync.already_held_alert", "ok", "other_device")]
    assert {row[3] for row in sync_world.audited()} == {first.record_id}
    assert sync_world.counts()["submission"] == 1


def test_a_record_that_came_damaged_or_is_too_large_is_not_stored(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    damaged, no_base64, largest, too_large = sender.records(4)
    largest = carrying(largest, b" " * 262_144)
    too_large = carrying(too_large, b" " * 262_145)
    items: list[Json] = [
        {**damaged.as_item(), "payload": base64.b64encode(damaged.payload + b" ").decode()},
        {**no_base64.as_item(), "payload": "ಇದು base64 ಅಲ್ಲ"},
        too_large.as_item(),
        largest.as_item(),
    ]
    answers = sender.answers(*items)
    assert [(answer["answer"], answer["reason"]) for answer in answers] == [
        ("try_later", "hash_mismatch"),
        ("try_later", "hash_mismatch"),
        ("try_later", "too_large"),
        ("held", "unreadable"),
    ]
    assert [set(answer) for answer in answers[:3]] == [{"record_id", "answer", "reason"}] * 3
    assert sync_world.audited()[:-1] == [
        ("sync.hash_mismatch", "refused", None, damaged.record_id),
        ("sync.hash_mismatch", "refused", None, no_base64.record_id),
    ]
    assert sync_world.rows("SELECT record_id FROM submission") == [(largest.record_id,)]


def test_one_bad_record_costs_the_other_19_nothing(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    records = sender.records(20)
    items = [record.as_item() for record in records]
    items[6]["payload_hash"] = "0" * 64
    answers = sender.answers(*items)

    expected = ["received"] * 20
    expected[6] = "try_later"
    assert [answer["answer"] for answer in answers] == expected
    assert answers[6]["reason"] == "hash_mismatch"
    stored = sync_world.rows("SELECT record_id FROM submission ORDER BY ledger_no")
    assert stored == [(record.record_id,) for record in records if record is not records[6]]
    with transaction(sync_world.engine) as db:
        assert verify_chain(db) is None


def test_a_record_twice_in_one_batch_is_stored_once(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    first, second = sender.answers(record, record)
    assert (first["answer"], second["answer"]) == ("received", "already_held")
    assert first["receipt"] == second["receipt"]


def test_what_cannot_be_read_is_stored_signed_for_and_held(sync_world: SyncWorld) -> None:
    """Bytes that are no record, bytes that break the mapping, and bytes of an unknown format."""
    sender = sync_world.senders[0]
    one, two, three, good = sender.records(4)
    content = json.loads(two.payload)
    no_consent = {**content["answers"], "consent_count": "no"}
    unread = [
        carrying(one, b"\x00\xff not a record"),
        sender.record(1, answers=no_consent),
        carrying(three, three.payload.replace(b'"format":1,', b'"format":9,')),
    ]
    answers = sender.answers(*unread, good)

    assert [(answer["answer"], answer.get("reason")) for answer in answers] == [
        *[("held", "unreadable")] * 3, ("received", None)
    ]  # fmt: skip
    assert all(
        sync_world.signs_for(answer, record)
        for answer, record in zip(answers, [*unread, good], strict=True)
    )
    for record, version in zip(unread, (None, 1, None), strict=True):
        assert sync_world.one(
            "SELECT s.payload, s.form_version, s.arrival_hold_reason, l.content_hash, r.answer,"
            " r.hold_reason, h.status, h.hold_reason, h.head_name, h.collected_by, h.ledger_no,"
            " (SELECT count(*) FROM person WHERE household_id = h.id),"
            " (SELECT count(*) FROM household_version WHERE household_id = h.id)"
            " FROM submission s JOIN ledger_entry l USING (ledger_no)"
            " JOIN receipt_log r USING (record_id) JOIN household h ON h.id = s.record_id"
            " WHERE s.record_id = :record_id",
            record_id=record.record_id,
        ) == (
            record.payload, version, None, record.payload_hash, "held", "unreadable", "held",
            "unreadable", None, sender.phone.member_id, answers[unread.index(record)]["receipt"][
                "ledger_no"
            ], 0, 1,
        )  # fmt: skip
    assert sync_world.audited() == [
        ("sync.unreadable", "failed", why, record.record_id)
        for why, record in zip(
            ("not_json", "answers.consent_count", "unknown_format"), unread, strict=True
        )
    ]
    # A repeat says how it was answered the first time.
    (again,) = sender.answers(unread[0])
    assert (again["answer"], again["original_answer"], again["hold_reason"]) == (
        "already_held", "held", "unreadable"
    )  # fmt: skip


def test_nobody_else_is_told_whether_and_why_a_record_is_held(sync_world: SyncWorld) -> None:
    """The reason says something about the member who sent it first (PA-55)."""
    sender, stranger = sync_world.senders[:2]
    record = sender.record(0)
    (first,) = sender.answers(record, headers=sender.alone)
    assert (first["answer"], first["reason"]) == ("held", "no_live_sign_in")
    told = {"original_answer": "held", "hold_reason": "no_live_sign_in"}
    held = {"record_id": str(record.record_id), "answer": "already_held"}
    held["receipt"] = first["receipt"]

    assert stranger.answers(record) == [held]
    assert sender.answers(record) == [held | told]
    elsewhere = sync_world.sign_in(sender.phone.member_id)
    assert elsewhere.phone.device_id != sender.phone.device_id
    assert elsewhere.answers(record) == [held | told]
    # The member, entered again after a restore, has a new ID (PA-51).
    sync_world.as_admin(
        "UPDATE member SET former_ids = ARRAY[%s] WHERE id = %s",
        sender.phone.member_id,
        stranger.phone.member_id,
    )
    assert stranger.answers(record) == [held | told]


def test_bytes_that_say_another_record_or_revision_are_held(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    one, two = sender.records(2)
    swapped = dataclasses.replace(one, record_id=uuid.uuid4())
    raised = dataclasses.replace(two, rev=2)
    answers = sender.answers(swapped, raised)
    assert [answer["reason"] for answer in answers] == ["unreadable"] * 2
    assert [row[2] for row in sync_world.audited()] == ["another_record", "another_revision"]


def test_a_person_whom_another_household_has_makes_it_unreadable(sync_world: SyncWorld) -> None:
    """The database refuses the row. The savepoint keeps that from costing the submission."""
    sender = sync_world.senders[0]
    first = sender.record(0)
    second = sender.record(1, persons=json.loads(first.payload)["persons"])
    answers = sender.answers(first, second)
    assert [answer["answer"] for answer in answers] == ["received", "held"]
    assert sync_world.audited() == [
        ("sync.unreadable", "failed", "refused_by_database", second.record_id)
    ]
    assert sync_world.counts()["submission"] == 2


def test_a_record_of_somebody_else_is_not_stored(sync_world: SyncWorld) -> None:
    """Another member's, and one of the same member's earlier phone."""
    sender, other = sync_world.senders[:2]
    (theirs,) = other.records(1)
    earlier = sync_world.senders[2]
    now = sync_world.sign_in(earlier.phone.member_id)
    (left_behind,) = earlier.records(1)

    (answer,) = sender.answers(theirs)
    assert (answer["answer"], answer["reason"]) == ("try_later", "sign_in")
    (answer,) = now.answers(left_behind)
    assert (answer["answer"], answer["reason"]) == ("try_later", "sign_in")
    assert sync_world.counts() == NOTHING
    assert sync_world.audited() == [
        ("sync.identity_mismatch", "refused", "other_member", theirs.record_id),
        ("sync.identity_mismatch", "refused", "other_device", left_behind.record_id),
    ]


def test_bytes_that_cannot_be_read_may_still_say_whose_they_are(sync_world: SyncWorld) -> None:
    """A later format, and one blank too many. Whoever sends them would be their collector for good,
    because what a submission says of its sender is never changed.
    """
    sender, other, earlier = sync_world.senders[:3]
    now = sync_world.sign_in(earlier.phone.member_id)

    def unreadable(phone: Sender) -> list[Record]:
        one, two = phone.records(2)
        return [
            carrying(one, one.payload.replace(b'"format":1,', b'"format":2,')),
            carrying(two, two.payload + b" "),
        ]

    theirs, left_behind = unreadable(other), unreadable(earlier)
    answers = [*sender.answers(*theirs), *now.answers(*left_behind)]
    assert [(answer["answer"], answer["reason"]) for answer in answers] == [
        ("try_later", "sign_in")
    ] * 4
    assert sync_world.counts() == NOTHING
    assert [row[2] for row in sync_world.audited()] == ["other_member"] * 2 + ["other_device"] * 2
    # Their own phone brings them in.
    assert [answer["reason"] for answer in other.answers(*theirs)] == ["unreadable"] * 2


def test_bytes_that_name_nobody_are_held(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    nobody = (
        b"[]", b"7", b"{}", b'{"member_id":7,"device_id":null}',
        b'{"member_id":"' + b"9" * 36 + b'","device_id":"K7F2"}',
    )  # fmt: skip
    records = [
        carrying(record, payload)
        for record, payload in zip(sender.records(len(nobody)), nobody, strict=True)
    ]
    assert [answer["reason"] for answer in sender.answers(*records)] == ["unreadable"] * len(nobody)
    assert sync_world.rows("SELECT DISTINCT collected_by, device_id FROM household") == [
        (sender.phone.member_id, sender.phone.device_id)
    ]


@pytest.mark.parametrize("way", ["session", "alone"])
def test_what_is_out_of_order_is_written_down_with_who_sent_it(
    sync_world: SyncWorld, way: str
) -> None:
    sender, other = sync_world.senders[:2]
    damaged, strange = sender.records(2)
    sender.answers(
        {**damaged.as_item(), "payload_hash": "0" * 64},
        other.record(0),
        carrying(strange, b"no record"),
        headers=getattr(sender, way),
    )
    assert sync_world.rows(
        "SELECT action, actor_type, actor_id, device_id FROM audit_event"
        " WHERE action LIKE 'sync.%' ORDER BY id"
    ) == [
        (action, "member", sender.phone.member_id, sender.phone.device_id)
        for action in ("sync.hash_mismatch", "sync.identity_mismatch", "sync.unreadable")
    ]


@pytest.mark.parametrize("way", ["session", "alone"])
def test_a_former_id_of_the_member_is_the_member(sync_world: SyncWorld, way: str) -> None:
    """After a restore the member has a new ID, and the phone still writes the old one (PA-51)."""
    sender = sync_world.senders[0]
    former = uuid.uuid4()
    record = sender.record(0, member_id=str(former))
    (refused,) = sender.answers(record, headers=getattr(sender, way))
    assert (refused["answer"], refused["reason"]) == ("try_later", "sign_in")

    sync_world.as_admin(
        "UPDATE member SET former_ids = ARRAY[%s] WHERE id = %s", former, sender.phone.member_id
    )
    (answer,) = sender.answers(record, headers=getattr(sender, way))
    assert answer["answer"] == ("received" if way == "session" else "held")
    assert sync_world.signs_for(answer, record)
    assert sync_world.one(
        "SELECT s.member_id, h.collected_by, s.payload FROM submission s, household h"
    ) == (sender.phone.member_id, sender.phone.member_id, record.payload)


def test_an_erased_record_gets_its_receipt_and_is_not_stored_again(
    sync_world: SyncWorld, monkeypatch: pytest.MonkeyPatch
) -> None:
    sender = sync_world.senders[0]
    erased, other = sender.records(2)
    receipt: Receipt = sync_world.app.state.receipt_signer.receipt(
        record_id=erased.record_id,
        rev=1,
        payload_hash=erased.payload_hash,
        ledger_no=7,
        ledger_epoch=1,
        server_time=datetime.fromisoformat("2027-03-08T05:46:09+00:00"),
    )
    listed = {erased.record_id: receipt}
    monkeypatch.setattr(
        erasure_hook, "erased_receipt", lambda _db, record_id: listed.get(record_id)
    )
    first, second = sender.answers(erased, other)
    assert (first["answer"], first["receipt"]["ledger_no"]) == ("received", 7)
    assert sync_world.signs_for(first, erased)
    assert second["answer"] == "received"
    assert sync_world.rows("SELECT record_id FROM submission") == [(other.record_id,)]


def test_the_route_is_open_to_a_phone_that_uploads() -> None:
    declared = declaration_of(routes.send_batch)
    assert declared is not None
    assert (declared.route_class, declared.write, declared.repeat, declared.audit) == (
        "device-upload", True, "natural", None
    )  # fmt: skip
