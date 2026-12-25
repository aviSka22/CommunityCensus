"""What a phone reports at a check-in, and what the server keeps of it (PA-32, PA-33, PA-47)."""

import json
import uuid
from typing import Any

import pytest

from tests.conftest import ErrorBodyCheck
from tests.sync.conftest import FIRST_MARKERS, NO_RECORDS, Json, Sender, SyncWorld

CHECK_INS = 20
ALONE = {"server_time", "ledger_epoch", "resend", "report_counter", "events_ack"}
KEYS_FILE_LOST: Json = {"reason": "key_absent", "file_no": 1}


def rows_of(world: SyncWorld, sender: Sender) -> list[Json]:
    """What is kept of this phone's files, but for the time at which it came."""
    return [
        {name: value for name, value in row[0].items() if name != "received_at"}
        for row in world.rows(
            "SELECT to_jsonb(device_report) FROM device_report WHERE file_id = :file_id"
            " ORDER BY file_no",
            file_id=sender.file_id,
        )
    ]


def store_event() -> Json:
    return {"event_id": str(uuid.uuid4()), "kind": "store_event", "detail": KEYS_FILE_LOST}


def test_twenty_check_ins_leave_one_report_of_each_phone(sync_world: SyncWorld) -> None:
    """The newest of each, as the phone made it. What it told once stays (PA-32)."""
    phones = sync_world.senders[:3]
    village = str(uuid.uuid4())
    events = {id(phone): store_event() for phone in phones}
    latest = {}
    for turn in range(1, CHECK_INS + 1):
        for number, phone in enumerate(phones):
            changes: Json = {
                "app_version": f"1.4.{turn}", "app_build": 100 + turn, "platform": "ios",
                "os_version": f"18.{turn}", "model": f"Synthetic {number}", "rooted": None,
                "schema_version": 7 + turn, "form_version_in_use": turn,
                "counts": NO_RECORDS | {"saved": turn, "secured": 100 * number + turn},
                "highest_receipt": {"epoch": 1, "ledger_no": 1000 * number + turn},
                "declined": [{"village_id": village, "count": turn}],
                "free_space_mb": 5000 - turn,
                "markers": FIRST_MARKERS | {"forms": turn, "places_version": turn},
                "events": [events[id(phone)]] if turn == 1 else [],
            }  # fmt: skip
            latest[id(phone)] = changes
            answer = phone.check_in(**changes)
            assert answer["report_counter"] == turn
    assert sync_world.one("SELECT count(*) FROM device_report") == (3,)
    for phone in phones:
        said = latest[id(phone)]
        (row,) = rows_of(sync_world, phone)
        assert row == {
            "file_id": str(phone.file_id), "file_no": 1,
            "member_id": str(phone.phone.member_id), "device_id": str(phone.phone.device_id),
            "report_counter": CHECK_INS, "auth_mode": "session", "byte_format": 1,
            "phone_time": "2027-03-08T11:30:00.000Z", "cipher_version": "4.12.0 community",
            "declined": {village: CHECK_INS}, "markers_in": said["markers"],
            "highest_receipt_epoch": 1,
            "highest_receipt_no": said["highest_receipt"]["ledger_no"],
        } | {
            name: said[name]
            for name in ("app_version", "app_build", "platform", "os_version", "model", "rooted",
                         "schema_version", "form_version_in_use", "counts", "free_space_mb")
        }  # fmt: skip
        assert sync_world.rows(
            "SELECT id, member_id, kind, detail FROM phone_event WHERE device_id = :device_id",
            device_id=phone.phone.device_id,
        ) == [
            (
                uuid.UUID(events[id(phone)]["event_id"]),
                phone.phone.member_id,
                "store_event",
                KEYS_FILE_LOST,
            )
        ]


def test_a_late_report_changes_nothing(sync_world: SyncWorld) -> None:
    """A lower counter, and the same one again, are answered with the counter that is kept."""
    phone = sync_world.senders[0]
    late = phone.report(counts=NO_RECORDS | {"saved": 9}, app_build=1)
    newest = phone.report(counts=NO_RECORDS | {"saved": 2}, app_build=2)
    kept: list[tuple[Any, ...]] = []
    for sent in (newest, late, newest | {"app_build": 3}, late):
        answer = sync_world.check_in(sent, phone.session)
        assert (answer.status_code, answer.json()["report_counter"]) == (200, 2)
        # Every column, the time of its arrival too.
        kept.append(sync_world.one("SELECT to_jsonb(device_report) FROM device_report"))
    assert kept[0][0]["app_build"] == 2
    assert kept == [kept[0]] * 4


def test_a_hundred_check_ins_keep_no_answer(sync_world: SyncWorld) -> None:
    """Each is worked out afresh. There is no row for a contact, nor one for a repeat (PA-33)."""
    phone = sync_world.senders[0]
    (audited,) = sync_world.one("SELECT count(*) FROM audit_event")
    for _ in range(100):
        phone.check_in()
    assert sync_world.one(
        "SELECT (SELECT count(*) FROM idempotency_key), (SELECT count(*) FROM device_report),"
        " (SELECT count(*) FROM phone_event), (SELECT count(*) FROM audit_event)"
    ) == (0, 1, 0, audited)


def test_an_event_that_is_sent_five_times_is_stored_once(sync_world: SyncWorld) -> None:
    phone = sync_world.senders[0]
    lost = [str(uuid.uuid4()) for _ in range(3)]
    events = [
        store_event(),
        {"event_id": str(uuid.uuid4()), "kind": "failed_receipts", "detail": {"count": 4}},
        {
            "event_id": str(uuid.uuid4()),
            "kind": "trimmed_above_floor",
            "detail": {"record_ids": lost},
        },
    ]
    said = [event["event_id"] for event in events]
    for turn in range(5):
        # Once too on the credential, by which a phone without a session reports.
        headers = phone.alone if turn == 3 else phone.session
        assert phone.check_in(headers, events=events)["events_ack"] == said
    kept = sync_world.rows("SELECT id::text, kind, detail FROM phone_event ORDER BY kind")
    assert kept == sorted(
        ((event["event_id"], event["kind"], event["detail"]) for event in events),
        key=lambda row: row[1],
    )


def test_an_event_that_nobody_can_read_keeps_nothing_back(sync_world: SyncWorld) -> None:
    """The phone goes on sending it. The others are stored, and the answer is whole."""
    phone = sync_world.senders[0]
    good = store_event()
    unread: list[object] = [
        store_event() | {"kind": "from_a_later_app"},
        store_event() | {"detail": {"reason": "key_absent"}},
        {"event_id": str(uuid.uuid4()), "kind": "trimmed_above_floor", "detail": {}},
        "no event",
        store_event() | {"event_id": "7"},
    ]
    answer = phone.check_in(events=[unread[0], good, *unread[1:]])
    assert answer["events_ack"] == [good["event_id"]]
    assert "statuses" in answer
    assert sync_world.rows("SELECT id::text FROM phone_event") == [(good["event_id"],)]
    said = [line for line in sync_world.log.lines if line["event"] == "phone_event_unread"]
    assert len(said) == len(unread)


def test_a_file_that_was_set_aside_has_its_own_row(sync_world: SyncWorld) -> None:
    """Two rows and never more. The kept file says only how many of its households wait (PA-47)."""
    phone = sync_world.senders[0]
    villages = {str(uuid.uuid4()): 3, str(uuid.uuid4()): 5}
    declined = [{"village_id": village, "count": count} for village, count in villages.items()]
    phone.check_in(declined=declined, counts=NO_RECORDS | {"saved": 4, "secured": 60})
    (earlier,) = rows_of(sync_world, phone)
    event = store_event()
    for turn in range(CHECK_INS):
        phone.check_in(
            file_no=2,
            kept_files=[{"file_no": 1, "unsent": 7}],
            events=[event] if turn < 2 else [],
            counts=NO_RECORDS | {"saved": turn},
        )
    kept, current = rows_of(sync_world, phone)
    assert kept == earlier | {
        "counts": earlier["counts"] | {"saved": 7},
        "report_counter": 1 + CHECK_INS,
    }
    assert kept["declined"] == villages
    assert (current["file_no"], current["counts"]["saved"]) == (2, CHECK_INS - 1)
    assert sync_world.rows("SELECT id::text, detail FROM phone_event") == [
        (event["event_id"], KEYS_FILE_LOST)
    ]
    # It opened and sent what it had. Then an older report comes late.
    late = phone.report(file_no=2, kept_files=[{"file_no": 1, "unsent": 7}])
    phone.check_in(file_no=2, kept_files=[{"file_no": 1, "unsent": 0}])
    assert sync_world.check_in(late, phone.session).status_code == 200
    kept, current = rows_of(sync_world, phone)
    assert (kept["counts"]["saved"], kept["counts"]["secured"]) == (0, 60)
    assert len(rows_of(sync_world, phone)) == 2


def test_a_kept_file_that_never_reported_has_a_row_too(sync_world: SyncWorld) -> None:
    phone = sync_world.senders[0]
    phone.check_in(file_no=3, kept_files=[{"file_no": 1, "unsent": 2}, {"file_no": 2, "unsent": 0}])
    known = {"file_id", "file_no", "member_id", "device_id", "report_counter", "counts"}
    kept = rows_of(sync_world, phone)
    assert [(row["file_no"], row["counts"]) for row in kept[:2]] == [
        (1, {"saved": 2}),
        (2, {"saved": 0}),
    ]
    for row in kept[:2]:
        assert {name for name, value in row.items() if value is not None} == known


def test_the_same_totals_twice_change_nothing(sync_world: SyncWorld) -> None:
    """Families who declined are told as the total stands, so that a repeat adds nothing."""
    phone = sync_world.senders[0]
    declined = [{"village_id": str(uuid.uuid4()), "count": 6}]
    for _ in range(2):
        phone.check_in(declined=declined)
        (row,) = rows_of(sync_world, phone)
        assert row["declined"] == {declined[0]["village_id"]: 6}
    assert sync_world.one(
        "SELECT sum(value::int) FROM device_report, jsonb_each_text(declined)"
    ) == (6,)


def test_nobody_reports_for_another_member(
    sync_world: SyncWorld, standard_error: ErrorBodyCheck
) -> None:
    """The ID of a file is no secret, and not proof of anything."""
    owner, other = sync_world.senders[:2]
    owner.check_in(counts=NO_RECORDS | {"saved": 7})
    before = sync_world.rows("SELECT to_jsonb(device_report) FROM device_report")
    for headers in (other.session, other.alone):
        refused = sync_world.check_in(
            other.report(
                file_id=str(owner.file_id), report_counter=99, events=[store_event()],
                kept_files=[{"file_no": 2, "unsent": 0}],
            ),
            headers,
        )  # fmt: skip
        assert refused.status_code == 422
        error = standard_error(refused.json())
        assert (error["code"], error["fields"]) == (
            "invalid_request",
            [{"path": "body.file_id", "reason": "not_yours"}],
        )
    assert sync_world.rows("SELECT to_jsonb(device_report) FROM device_report") == before
    assert sync_world.one("SELECT count(*) FROM phone_event") == (0,)
    # Nor does it become a file that the other one set aside.
    other.check_in(
        file_id=str(owner.file_id), file_no=2, report_counter=99,
        kept_files=[{"file_no": 1, "unsent": 0}],
    )  # fmt: skip
    first = "SELECT to_jsonb(device_report) FROM device_report WHERE file_no = 1"
    assert sync_world.rows(first) == before


@pytest.mark.parametrize(
    "markers",
    [
        {},
        None,
        FIRST_MARKERS | {"ledger_epoch": 0},
        FIRST_MARKERS | {"secured_up_to": -1},
        FIRST_MARKERS | {"secured_up_to": "far"},
        FIRST_MARKERS | {"status": {"epoch": 1}},
        FIRST_MARKERS | {"status": {"epoch": 1, "ledger_no": 2**60}},
        FIRST_MARKERS | {"forms": None},
        {name: value for name, value in FIRST_MARKERS.items() if name != "places_version"},
    ],
)
def test_a_bad_marker_has_its_own_answer(
    sync_world: SyncWorld, standard_error: ErrorBodyCheck, markers: object
) -> None:
    """The phone asks again with the lowest ones, whatever stood in its file."""
    phone = sync_world.senders[0]
    refused = sync_world.check_in(phone.report(markers=markers), phone.session)
    assert (refused.status_code, standard_error(refused.json())["code"]) == (400, "bad_marker")
    assert sync_world.one("SELECT count(*) FROM device_report") == (0,)


@pytest.mark.parametrize(
    ("changes", "path"),
    [
        ({"file_no": 0}, "body.file_no"),
        ({"report_counter": 0}, "body.report_counter"),
        ({"platform": "windows"}, "body.platform"),
        ({"model": "x" * 101}, "body.model"),
        ({"model": "a\u0000b"}, "body.model"),
        ({"counts": {"saved": 1}}, "body.counts.received"),
        ({"file_id": "1"}, "body.file_id"),
        ({"events": [{}] * 51}, "body.events"),
        ({"trim_due": [{"record_id": str(uuid.uuid4())}]}, "body.trim_due.0.rev"),
        ({"kept_files": [{"file_no": 1, "unsent": 0}]}, "body"),
        ({"kept_files": [{"file_no": 2, "unsent": 0}] * 2}, "body"),
    ],
)
def test_a_report_that_cannot_be_read_is_refused(
    sync_world: SyncWorld, standard_error: ErrorBodyCheck, changes: Json, path: str
) -> None:
    phone = sync_world.senders[0]
    refused = sync_world.check_in(phone.report(**changes), phone.session)
    error = standard_error(refused.json())
    assert (refused.status_code, error["code"]) == (422, "invalid_request")
    assert path in {field["path"] for field in error["fields"]}
    assert sync_world.one("SELECT count(*) FROM device_report") == (0,)


def test_a_later_app_may_say_more(sync_world: SyncWorld) -> None:
    """Every app ever released checks in until the census closes, whichever server it meets."""
    phone = sync_world.senders[0]
    counts = NO_RECORDS | {"from_a_later_app": 1}
    answer = phone.check_in(counts=counts, from_a_later_app={"any": "thing"})
    assert answer["report_counter"] == 1
    (row,) = rows_of(sync_world, phone)
    assert row["counts"] == NO_RECORDS


def test_who_may_check_in(sync_world: SyncWorld, standard_error: ErrorBodyCheck) -> None:
    """A session, or the upload credential of a phone that has none any more."""
    phone = sync_world.senders[0]
    report = phone.report()
    for headers in ({"X-App-Version": "1.4.2"}, {"Authorization": "Bearer ccs_nobody"}):
        refused = sync_world.check_in(report, headers)
        assert refused.status_code == 401
        assert standard_error(refused.json())["code"] == "sign_in_required"
    assert sync_world.one("SELECT count(*) FROM device_report") == (0,)

    sync_world.as_admin(
        "UPDATE member SET state = 'switched_off' WHERE id = %s", phone.phone.member_id
    )
    refused = sync_world.check_in(report, phone.session)
    assert (refused.status_code, standard_error(refused.json())["code"]) == (
        403,
        "member_switched_off",
    )
    assert set(phone.check_in({**phone.session, **phone.alone})) == ALONE
    (row,) = rows_of(sync_world, phone)
    assert row["auth_mode"] == "credential"


def test_the_longest_report_fits(sync_world: SyncWorld) -> None:
    """Every list at its end, and a phone that can say all of it gets its answer."""
    phone = sync_world.senders[0]
    sync_world.set("checkin.trim_cap", 2000)
    text = "\u0c95" * 100
    due = {
        "rev": 2**31 - 1, "payload_hash": "a" * 64, "ledger_no": 2**53 - 1,
        "ledger_epoch": 2**31 - 1, "server_time": "2027-03-08T11:30:00.000000Z",
        "key_id": text, "signature": text,
    }  # fmt: skip
    report = phone.report(
        app_version=text, os_version=text, model=text, cipher_version=text, phone_time=text,
        kept_files=[{"file_no": 2**31 - 1 - number, "unsent": 2**31 - 1} for number in range(100)],
        events=[
            {
                "event_id": str(uuid.uuid4()),
                "kind": "trimmed_above_floor",
                "detail": {"record_ids": [str(uuid.uuid4()) for _ in range(500)]},
            }
            for _ in range(50)
        ],
        held_listed=[
            {"record_id": str(uuid.uuid4()), "payload_hash": "a" * 64} for _ in range(200)
        ],
        declined=[{"village_id": str(uuid.uuid4()), "count": 2**31 - 1} for _ in range(2000)],
        trim_due=[{"record_id": str(uuid.uuid4())} | due for _ in range(2000)],
    )  # fmt: skip
    # As a phone writes it: each character of another script as \\uXXXX, which is the longest way.
    assert len(json.dumps(report)) > 2 * 1024 * 1024
    answer = sync_world.check_in(report, phone.session)
    assert answer.status_code == 200, answer.text
    assert len(answer.json()["events_ack"]) == 50
