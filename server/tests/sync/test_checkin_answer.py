"""What a check-in answers: only what is new, and only what this phone may hear (PA-25, PA-33)."""

import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import event, text

from app.core.actor import Actor
from app.core.db import transaction
from app.modules.sync.checkin.parts import releases
from app.modules.sync.pause import begin_pause, end_pause
from app.modules.sync.receipts import Receipt, ReceiptSigner
from app.modules.sync.release import Listed, release
from tests.areas.conftest import Places
from tests.areas.samples import PLACES, VILLAGE, WARD, with_changes
from tests.areas.test_routes import Phone, as_told
from tests.forms.conftest import Forms
from tests.forms.samples import VERSION_2
from tests.forms.test_location_rules import rules as location_rules
from tests.sync.conftest import FIRST_MARKERS, Json, Sender, SyncWorld

ON_CREDENTIAL = {
    "report_counter", "events_ack", "server_time", "ledger_epoch", "secured", "resend", "held",
}  # fmt: skip
WITH_SESSION = {
    "statuses", "status_marker", "statuses_more", "min_collect_build", "min_collect_now",
    "form_test_group", "reference", "trim_cap", "trim_days",
}  # fmt: skip


def markers(**changes: object) -> Json:
    return FIRST_MARKERS | changes


def publish_marker(world: SyncWorld, up_to: int, epoch: int = 1, source: str = "standin") -> None:
    """As the job ``sync.publish_marker`` leaves it."""
    published_at = datetime.now(UTC)
    signed = world.app.state.receipt_signer.secured(
        secured_up_to=up_to, ledger_epoch=epoch, source=source, published_at=published_at
    )
    with transaction(world.engine) as db:
        db.execute(
            text("""
                WITH copy AS (
                    INSERT INTO backup_run (id, kind, environment, started_at, finished_at, result,
                        checksum, manifest_key)
                    SELECT gen_random_uuid(), 'nightly_copy', 'test', now(), now(), 'verified',
                        repeat('0', 64), 'manifest.json' WHERE :source = 'offsite'
                    RETURNING id
                )
                INSERT INTO secured_marker (ledger_epoch, secured_up_to, source, backup_run_id,
                    published_at, key_id, signature)
                VALUES (:epoch, :up_to, :source, (SELECT id FROM copy), :published_at, :key_id,
                    :signature)
            """),
            {
                "source": source, "epoch": epoch, "up_to": up_to, "published_at": published_at,
                "key_id": signed.key_id, "signature": signed.signature,
            },
        )  # fmt: skip


def signs_marker(world: SyncWorld, marker: Json) -> bool:
    return world.signed(
        marker, "census-secured-v1", marker["secured_up_to"], marker["ledger_epoch"],
        marker["source"], marker["published_at"], marker["key_id"],
    )  # fmt: skip


def signs_held(world: SyncWorld, answer: Json) -> bool:
    """Also that the list is of this answer: a phone uses it for no other."""
    held = answer["held"]
    records = [f"{one['record_id']} {one['payload_hash']}" for one in held["records"]]
    return held["server_time"] == answer["server_time"] and world.signed(
        held, "census-held-v1", held["server_time"], *records, held["key_id"]
    )


def receipts(sender: Sender, count: int) -> list[Json]:
    """Households that the server signed for, as the phone names them once they are due."""
    return [answer["receipt"] for answer in sender.answers(*sender.records(count))]


def named(answer: Json) -> list[str]:
    return [one["record_id"] for one in answer["held"]["records"]]


def test_a_phone_that_has_everything_hears_nothing_new(sync_world: SyncWorld) -> None:
    phone = sync_world.senders[0]
    before = datetime.now(UTC)
    answer = phone.check_in(markers=markers(forms=1))
    at = datetime.fromisoformat(answer.pop("server_time"))
    assert before - timedelta(seconds=5) < at < datetime.now(UTC) + timedelta(seconds=5)
    assert answer == {
        "report_counter": 1, "events_ack": [], "ledger_epoch": 1, "resend": [], "statuses": [],
        "status_marker": {"epoch": 1, "ledger_no": 0}, "statuses_more": False,
        "min_collect_build": 0, "min_collect_now": False, "form_test_group": False,
        "reference": {"forms_marker": 1, "places": {"list_id": "base", "version": 0}},
        "trim_cap": 500, "trim_days": 7,
    }  # fmt: skip


def test_the_credential_hears_what_it_needs_and_nothing_else(
    sync_world: SyncWorld, asked: list[tuple[uuid.UUID, list[Listed]]]
) -> None:
    """With everything new that there can be. It releases nothing and is told no status."""
    phone = sync_world.senders[0]
    due = receipts(phone, 2)
    (held,) = phone.answers(phone.record(90), headers=phone.alone)
    release_all(sync_world, [held["record_id"]])
    sync_world.raise_epoch(floor=4)
    publish_marker(sync_world, 4, epoch=2)
    told = {
        "trim_due": due,
        "held_listed": [{"record_id": held["record_id"], "payload_hash": "a" * 64}],
    }
    alone = phone.check_in(phone.alone, **told)
    assert set(alone) == ON_CREDENTIAL
    assert (len(alone["resend"]), alone["secured"]["secured_up_to"], len(named(alone))) == (1, 4, 2)
    assert asked == []
    signed_in = phone.check_in(**told)
    assert set(signed_in) == ON_CREDENTIAL | WITH_SESSION
    assert [one["status"] for one in signed_in["statuses"]] == ["released"]
    assert len(asked) == 1


def test_a_marker_is_sent_only_when_it_is_newer(sync_world: SyncWorld) -> None:
    phone = sync_world.senders[0]
    assert "secured" not in phone.check_in()
    publish_marker(sync_world, 100, source="offsite")
    publish_marker(sync_world, 200, source="standin")
    publish_marker(sync_world, 200, source="offsite")
    publish_marker(sync_world, 150)
    for known, told in ((0, 200), (199, 200), (200, None), (201, None)):
        answer = phone.check_in(markers=markers(secured_up_to=known))
        assert answer.get("secured", {}).get("secured_up_to") == told
    marker = phone.check_in()["secured"]
    # Of two for one number the one with a real copy behind it: every build of the app takes it.
    assert (marker["source"], signs_marker(sync_world, marker)) == ("offsite", True)
    assert not signs_marker(sync_world, marker | {"secured_up_to": 201})


def test_a_marker_of_an_earlier_epoch_is_never_sent(sync_world: SyncWorld) -> None:
    """What it stood for was lost. The next one comes with the instructions that lead to it."""
    phone = sync_world.senders[0]
    phone.answers(*phone.records(3))
    publish_marker(sync_world, 3)
    sync_world.raise_epoch(floor=2)
    known = markers(secured_up_to=3)
    answer = phone.check_in(markers=known)
    assert ("secured" in answer, [one["ledger_epoch"] for one in answer["resend"]]) == (False, [2])
    publish_marker(sync_world, 2, epoch=2)
    answer = phone.check_in(markers=known)
    assert (answer["secured"]["ledger_epoch"], answer["secured"]["secured_up_to"]) == (2, 2)
    after = markers(ledger_epoch=2, secured_up_to=2)
    assert "secured" not in phone.check_in(markers=after)


def test_no_marker_is_told_during_a_pause(sync_world: SyncWorld) -> None:
    """The server lost entries: a number of this epoch may be another household now."""
    phone = sync_world.senders[0]
    phone.answers(*phone.records(3))
    publish_marker(sync_world, 3)
    with transaction(sync_world.engine) as db:
        assert begin_pause(db, epoch=1, by="synthetic")
    assert "secured" not in phone.check_in()
    with transaction(sync_world.engine) as db:
        end_pause(db, by="synthetic")
    assert phone.check_in()["secured"]["secured_up_to"] == 3


def test_every_restore_since_the_phones_epoch_is_told_in_its_order(sync_world: SyncWorld) -> None:
    """A phone that was away for three of them applies one after the other (PA-25)."""
    phone = sync_world.senders[0]
    phone.answers(*phone.records(9))
    for floor in (9, 5, 7):
        sync_world.raise_epoch(floor=floor)
    for epoch, told in ((1, [2, 3, 4]), (3, [4]), (4, []), (5, [])):
        answer = phone.check_in(markers=markers(ledger_epoch=epoch))
        assert [one["ledger_epoch"] for one in answer["resend"]] == told
        assert answer["ledger_epoch"] == 4
    instructions = phone.check_in(phone.alone)["resend"]
    assert [one["floor"] for one in instructions] == [9, 5, 7]
    for one in instructions:
        assert sync_world.signed(
            one, "census-resend-v1", one["ledger_epoch"], one["floor"], one["issued_at"],
            one["key_id"],
        )  # fmt: skip


def test_the_held_list_names_what_the_server_has(sync_world: SyncWorld) -> None:
    """At this very revision and with these very bytes. What is not on it the phone sends again."""
    phone, other = sync_world.senders[:2]
    here = receipts(phone, 3)
    of_another = receipts(other, 1)[0]
    wrong_bytes = here[0] | {"record_id": here[2]["record_id"]}
    wrong_revision = here[1] | {"rev": 2}
    unknown = here[1] | {"record_id": str(uuid.uuid4())}
    due = [here[0], wrong_bytes, wrong_revision, unknown, of_another]
    for headers in (phone.session, phone.alone):
        answer = phone.check_in(headers, trim_due=due)
        assert signs_held(sync_world, answer)
        assert answer["held"]["records"] == sorted(
            (
                {"record_id": one["record_id"], "payload_hash": one["payload_hash"]}
                for one in (here[0], of_another)
            ),
            key=lambda one: one["record_id"],
        )
    # A list of none is an answer too, and without a question there is no list.
    none = phone.check_in(trim_due=[unknown])
    assert (none["held"]["records"], signs_held(sync_world, none)) == ([], True)
    assert "held" not in phone.check_in()


def test_a_held_list_names_at_most_as_many_as_a_phone_may_ask_for(sync_world: SyncWorld) -> None:
    """5,000 due households take ten answers of 500 (PA-33)."""
    phone = sync_world.senders[0]
    due = receipts(phone, 1)[0]
    sync_world.without_guards(
        "INSERT INTO submission (record_id, rev, payload, payload_hash, device_id, member_id,"
        " received_at, ledger_no, auth_mode)"
        " SELECT gen_random_uuid(), 1, payload, payload_hash, device_id, member_id, now(),"
        " ledger_no + number, 'session' FROM submission, generate_series(1, 4999) AS number"
    )
    stored = sync_world.rows("SELECT record_id::text FROM submission ORDER BY ledger_no")
    everything = [due | {"record_id": record_id} for (record_id,) in stored]
    assert len(everything) == 5000
    answers = [
        named(phone.check_in(trim_due=everything[first : first + 500]))
        for first in range(0, 5000, 500)
    ]
    assert [len(answer) for answer in answers] == [500] * 10
    assert {one for answer in answers for one in answer} == {one["record_id"] for one in everything}
    # A phone that names more is heard for the first ones, and says the rest the next time.
    assert set(named(phone.check_in(trim_due=everything[:2000]))) == {
        one["record_id"] for one in everything[:500]
    }


def behind(world: SyncWorld) -> tuple[bool, list[tuple[object, ...]]]:
    """Whether markers are paused, and what was written about it."""
    (paused,) = world.one("SELECT value = 'true' FROM config WHERE key = 'markers_paused'")
    return paused, world.rows(
        "SELECT actor_type, subject_type, subject_id::text, detail FROM audit_event"
        " WHERE action = 'ledger.behind_phone' ORDER BY id"
    )


def test_a_lost_entry_pauses_the_markers_and_is_written_down_once(sync_world: SyncWorld) -> None:
    """The server signed for it in this very epoch and does not have it (PA-25, PA-33)."""
    phone = sync_world.senders[0]
    due = receipts(phone, 4)
    assert phone.check_in(trim_due=due)["held"]["records"]
    assert behind(sync_world) == (False, [])
    sync_world.lose_after(2)
    kept = sorted(one["record_id"] for one in due[:2])
    said = {"ledger_no": 3, "ledger_epoch": 1}
    entry = ("system", "household", due[2]["record_id"], said)
    for turn in range(50):
        answer = phone.check_in(phone.alone if turn % 2 else phone.session, trim_due=due)
        assert (named(answer), signs_held(sync_world, answer)) == (kept, True)
        assert behind(sync_world) == (True, [entry])
    # The new epoch ends the pause. The households are sent again and get new numbers.
    sync_world.raise_epoch(floor=2)
    again = [answer["receipt"] for answer in phone.answers(*sync_world.sent[2:4])]
    assert len(named(phone.check_in(trim_due=[*due[:2], *again]))) == 4
    assert behind(sync_world) == (False, [entry])


def test_the_answer_that_finds_a_loss_tells_no_marker(sync_world: SyncWorld) -> None:
    """Its numbers may stand for other households by now, also in the ledger of this very phone."""
    phone = sync_world.senders[0]
    due = receipts(phone, 3)
    publish_marker(sync_world, 3)
    assert phone.check_in(trim_due=due)["secured"]["secured_up_to"] == 3
    sync_world.lose_after(2)
    assert "secured" not in phone.check_in(trim_due=due)
    assert behind(sync_world)[0]


def test_an_older_receipt_that_no_restore_took_back_proves_a_loss(sync_world: SyncWorld) -> None:
    """Nobody noticed the loss before the restore, so the floor of the new epoch lies above it. Each
    phone goes on counting on what it was signed for.
    """
    phone, other = sync_world.senders[:2]
    due = receipts(phone, 4)
    sync_world.lose_after(2)
    receipts(other, 3)
    sync_world.raise_epoch(floor=5)
    sync_world.raise_epoch(floor=4)
    assert named(phone.check_in(trim_due=due[:2])) == sorted(one["record_id"] for one in due[:2])
    assert behind(sync_world) == (False, [])
    phone.check_in(trim_due=due)
    said = {"ledger_no": 3, "ledger_epoch": 1}
    entry = ("system", "household", due[2]["record_id"], said)
    assert behind(sync_world) == (True, [entry])
    # A lower floor tells every phone, whatever the other floors say.
    sync_world.raise_epoch(floor=2)
    phone.check_in(trim_due=due)
    assert behind(sync_world) == (False, [entry])
    sync_world.raise_epoch(floor=5)
    phone.check_in(trim_due=due)
    assert behind(sync_world) == (False, [entry])


@pytest.mark.parametrize("shown", ["at the floor", "since the restore"])
def test_a_loss_after_a_restore_that_was_told(sync_world: SyncWorld, shown: str) -> None:
    """The last entry that a floor has left counts like those above it, which came in this epoch."""
    phone = sync_world.senders[0]
    at_the_floor = receipts(phone, 2)[1]
    sync_world.raise_epoch(floor=2)
    (since,) = receipts(phone, 1)
    sync_world.lose_after(1)
    lost = at_the_floor if shown == "at the floor" else since
    phone.check_in(trim_due=[lost])
    said = {name: lost[name] for name in ("ledger_no", "ledger_epoch")}
    assert tuple(said.values()) == ((3, 2) if lost is since else (2, 1))
    assert behind(sync_world) == (True, [("system", "household", lost["record_id"], said)])


def test_a_receipt_of_an_epoch_that_the_server_has_forgotten(sync_world: SyncWorld) -> None:
    """The copy is from before the last raise, and after its restore nobody has raised the epoch."""
    phone = sync_world.senders[0]
    receipts(phone, 2)
    sync_world.raise_epoch(floor=2)
    due = receipts(phone, 2)
    assert [(one["ledger_epoch"], one["ledger_no"]) for one in due] == [(2, 3), (2, 4)]
    sync_world.lose_after(2)
    sync_world.without_guards("DELETE FROM resend_instruction", "UPDATE ledger_head SET epoch = 1")
    answer = phone.check_in(markers=markers(ledger_epoch=2), trim_due=due)
    assert (answer["ledger_epoch"], named(answer)) == (1, [])
    said = {"ledger_no": 3, "ledger_epoch": 2}
    assert behind(sync_world) == (True, [("system", "household", due[0]["record_id"], said)])


def test_what_a_phone_says_is_no_proof_of_a_loss(sync_world: SyncWorld) -> None:
    """Only a receipt that this server signed, and that no restore took back, stops its markers."""
    phone = sync_world.senders[0]
    first, second = receipts(phone, 2)
    changed: list[Json] = [
        first | {"ledger_no": 900},
        first | {"rev": 2},
        first | {"record_id": str(uuid.uuid4())},
        first | {"payload_hash": "a" * 64},
        first | {"signature": second["signature"]},
        first | {"signature": "no base64"},
        first | {"record_id": str(uuid.uuid4()), "key_id": "0123456789abcdef"},
        first | {"record_id": str(uuid.uuid4()), "ledger_epoch": 2},
    ]
    phone.check_in(trim_due=changed)
    assert behind(sync_world) == (False, [])
    # After a restore that was told, an older receipt is no news: the phone sends the household.
    sync_world.lose_after(1)
    sync_world.raise_epoch(floor=1)
    assert named(phone.check_in(trim_due=[first, second])) == [first["record_id"]]
    assert behind(sync_world) == (False, [])


def test_a_loss_that_is_told_meanwhile_stops_no_marker(
    sync_world: SyncWorld, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The epoch is raised after a check-in read it, and nothing would take the pause back."""
    phone = sync_world.senders[0]
    due = receipts(phone, 2)
    sync_world.lose_after(1)
    gave = ReceiptSigner.gave

    def after_the_raise(signer: ReceiptSigner, receipt: Receipt) -> bool:
        sync_world.raise_epoch(floor=1)
        return gave(signer, receipt)

    monkeypatch.setattr(ReceiptSigner, "gave", after_the_raise)
    answer = phone.check_in(trim_due=due)
    assert (answer["ledger_epoch"], named(answer)) == (1, [due[0]["record_id"]])
    assert behind(sync_world) == (False, [])


@pytest.fixture
def asked(monkeypatch: pytest.MonkeyPatch) -> list[tuple[uuid.UUID, list[Listed]]]:
    """What the hook of S26 is given."""
    calls: list[tuple[uuid.UUID, list[Listed]]] = []

    def hook(_db: object, member: uuid.UUID, device: uuid.UUID, listed: list[Listed]) -> None:
        calls.append((device, list(listed)))

    monkeypatch.setattr(releases, "release_after_expiry", hook)
    return calls


def test_the_first_check_in_after_a_sign_in_lists_what_waits(
    sync_world: SyncWorld, asked: list[tuple[uuid.UUID, list[Listed]]]
) -> None:
    phone = sync_world.senders[0]
    records = phone.records(20)
    phone.answers(*records, headers=phone.alone)
    listed = [
        {"record_id": str(one.record_id), "payload_hash": one.payload_hash} for one in records
    ]
    phone.check_in(phone.alone, held_listed=listed)
    phone.check_in(held_listed=[])
    assert asked == []
    phone.check_in(held_listed=listed)
    expected = [Listed(one.record_id, one.payload_hash) for one in records]
    assert asked == [(phone.phone.device_id, expected)]
    assert sync_world.one("SELECT count(*) FROM household WHERE status = 'held'") == (20,)


def release_all(world: SyncWorld, record_ids: list[str]) -> None:
    with transaction(world.engine) as db:
        done = release(
            db,
            [uuid.UUID(one) for one in record_ids],
            held_for=["no_live_sign_in"],
            reason_code="signed_in_again",
            actor=Actor("system"),
        )
    assert len(done) == len(record_ids)


def test_a_released_household_is_told_to_its_own_phone_alone(sync_world: SyncWorld) -> None:
    phone, other = sync_world.senders[:2]
    ours = phone.answers(*phone.records(2), headers=phone.alone)
    theirs = other.answers(*other.records(1), headers=other.alone)
    # One after the other: of several at once the lowest ID has the lowest number.
    release_all(sync_world, [ours[0]["record_id"]])
    release_all(sync_world, [theirs[0]["record_id"]])
    answer = phone.check_in()
    assert answer["statuses"] == [
        {
            "record_id": ours[0]["record_id"],
            "status": "released",
            "reason_code": "signed_in_again",
            "ledger_no": 4,
        }
    ]
    assert (answer["status_marker"], answer["statuses_more"]) == (
        {"epoch": 1, "ledger_no": 5},
        False,
    )
    assert phone.check_in(markers=markers(status=answer["status_marker"]))["statuses"] == []


@pytest.mark.parametrize("platform", ["android", "ios"])
def test_each_platform_has_its_own_lowest_build(sync_world: SyncWorld, platform: str) -> None:
    phone = sync_world.senders[0]
    sync_world.set(f"app.{platform}.min_collect_build", 321)
    sync_world.set(f"app.{platform}.min_collect_now", value=True)
    for asking in ("android", "ios"):
        answer = phone.check_in(platform=asking)
        told = (answer["min_collect_build"], answer["min_collect_now"])
        assert told == ((321, True) if asking == platform else (0, False))


def fetched_forms(phone: Sender, since: int) -> tuple[int, list[int], list[str]]:
    """The marker with which the route of the form answers, the versions and the location rules."""
    page = phone.world.client.get(
        "/v1/reference/forms", params={"since": since}, headers=phone.session
    )
    assert page.status_code == 200, page.text
    body = page.json()
    return (
        body["marker"],
        [version["version_no"] for version in body["versions"]],
        [rule["rule"] for rule in body["location_rules"]],
    )


def test_the_marker_of_the_form_differs_only_when_there_is_something_to_fetch(
    sync_world: SyncWorld,
) -> None:
    """With what the route of the form then has for this member (S10)."""
    outside, tester = sync_world.senders[:2]
    sync_world.as_admin(
        "UPDATE member SET form_test_group = true WHERE id = %s", tester.phone.member_id
    )

    def told(phone: Sender, known: int) -> int:
        answer = phone.check_in(markers=markers(forms=known))
        assert answer["form_test_group"] is (phone is tester)
        return int(answer["reference"]["forms_marker"])

    def fetched(phone: Sender, since: int) -> tuple[int, list[int]]:
        marker, versions, _rules = fetched_forms(phone, since)
        return marker, versions

    first, _ = fetched(outside, 0)
    assert (told(outside, 0), told(outside, first), told(tester, first)) == (first,) * 3
    # A version that is only tried out: news to the one who tries, and to nobody else.
    forms = Forms(sync_world.engine)
    forms.load(VERSION_2)
    assert (told(outside, first), fetched(outside, first)) == (first, (first, []))
    newest = told(tester, first)
    assert newest > first
    assert fetched(tester, first) == (newest, [2])
    # Who left the group knows a number that the member's own versions never reached.
    sync_world.as_admin("UPDATE member SET form_test_group = false")
    assert told(outside, newest) == newest
    forms.publish(2)
    assert told(outside, newest) == newest + 1
    # After a restore a phone can know a number that was never given.
    assert told(outside, 99) == newest + 1
    # Where phones look for their location is numbered with the versions (S15).
    forms.load_places()
    forms.apply_rules(location_rules("off"))
    assert (told(outside, newest + 1), fetched(outside, newest + 1)) == (
        newest + 2,
        (newest + 2, []),
    )
    assert told(outside, newest + 2) == newest + 2


def test_after_a_restore_a_phone_begins_again_with_the_form(sync_world: SyncWorld) -> None:
    """What changes after it has the numbers that the phone knows from what was lost, and nothing
    in an answer can show that. So a phone takes its own number back to 0 with each new epoch.
    """
    phone, forms = sync_world.senders[0], Forms(sync_world.engine)
    forms.load_places()
    (in_the_copy,) = sync_world.one("SELECT last_value FROM form_change_seq")
    forms.load(VERSION_2)
    forms.publish(2)
    known, _, _ = fetched_forms(phone, in_the_copy)

    sync_world.without_guards(
        "DELETE FROM form_version WHERE version_no = 2",
        "SELECT setval('form_change_seq', %(last)s)",
        last=in_the_copy,
    )
    sync_world.raise_epoch(floor=0)
    forms.apply_rules(location_rules("off"))
    forms.apply_rules(location_rules("required"))

    def told(marker: int) -> int:
        answer = phone.check_in(markers=markers(forms=marker))
        return int(answer["reference"]["forms_marker"])

    assert (told(known), fetched_forms(phone, known)) == (known, (known, [], []))
    assert (told(0), fetched_forms(phone, 0)) == (known, (known, [1], ["required"]))


def test_after_a_restore_a_phone_keeps_its_places_and_misses_none(sync_world: SyncWorld) -> None:
    """The copy is older than the phone's list. Once the committed list is loaded again, the phone
    hears of what came since its own version, and of nothing that it has already (S14, PA-25).
    """
    sender, lists = sync_world.senders[0], Places(sync_world.engine)
    phone = Phone(sync_world.client, sender.token)
    second = with_changes(PLACES, replace(VILLAGE, name_en="Sample renamed"))
    third = with_changes(second, replace(WARD, name_en="Sample renamed too"))

    def told() -> tuple[str, int]:
        """What a check-in names. A phone fetches when that is its list and a higher version."""
        answer = sender.check_in(markers=markers(places_version=phone.version))
        named = answer["reference"]["places"]
        return named["list_id"], named["version"]

    lists.load(PLACES)
    lists.load(second)
    phone.catch_up()
    assert (told(), phone.version, phone.rows) == ((phone.list_id, 2), 2, as_told(second))

    sync_world.without_guards("DELETE FROM area_alias", "DELETE FROM area")
    lists.load(PLACES)
    sync_world.raise_epoch(floor=0)
    assert told() == (phone.list_id, 1)
    refused = phone.ask()
    assert (refused.status_code, refused.json()["error"]["code"]) == (400, "bad_marker")

    lists.load(third)
    assert told() == (phone.list_id, 3)
    page = phone.page()
    assert ([row["id"] for row in page["areas"]], page["aliases"]) == ([str(WARD.id)], [])
    phone.catch_up()
    assert (phone.version, phone.rows) == (3, as_told(third))


def test_what_a_check_in_costs_the_database(sync_world: SyncWorld) -> None:
    """Seven statements when nothing is new and four on the credential, however much there is."""
    phone = sync_world.senders[0]
    statements: list[str] = []

    @event.listens_for(sync_world.app.state.engine, "before_cursor_execute")
    def note(_connection: object, _cursor: object, statement: str, *_rest: object) -> None:
        statements.append(statement)

    def cost(headers: dict[str, str] | None = None, **changes: object) -> int:
        statements.clear()
        phone.check_in(headers, **changes)
        return len(statements)

    due = receipts(phone, 20)
    quiet = markers(forms=1, status={"epoch": 1, "ledger_no": 20})
    phone.check_in()
    assert cost(markers=quiet) == 7
    assert cost(phone.alone, markers=quiet) == 4
    # Each matter that a phone brings costs one more, for one household as for twenty, and what it
    # may let go another one, for the restore checks.
    assert cost(markers=quiet, trim_due=due[:1]) == cost(markers=quiet, trim_due=due) == 9
    kept = [{"file_no": number, "unsent": 1} for number in range(2, 22)]
    assert cost(markers=quiet, kept_files=kept[:1]) == cost(markers=quiet, kept_files=kept) == 8


def test_a_check_in_waits_for_nobody(sync_world: SyncWorld) -> None:
    """While households are being stored the head of the ledger is locked. When many phones find one
    loss at once, the first of them holds the row that stops the markers.
    """
    phone = sync_world.senders[0]
    due = receipts(phone, 2)
    sync_world.lose_after(1)
    with transaction(sync_world.engine) as busy:
        busy.execute(text("SELECT 1 FROM ledger_head FOR UPDATE"))
        busy.execute(text("SELECT 1 FROM config WHERE key = 'markers_paused' FOR UPDATE"))
        with ThreadPoolExecutor(1) as pool:
            answer = pool.submit(phone.check_in, trim_due=due).result(timeout=30)
        assert named(answer) == [due[0]["record_id"]]
        assert behind(sync_world) == (False, [])
    phone.check_in(trim_due=due)
    assert behind(sync_world)[0]


def test_ten_reports_at_once_leave_the_newest(sync_world: SyncWorld) -> None:
    """As when a phone gives up on an answer that is still under way, and asks again."""
    phone = sync_world.senders[0]
    known = {"event_id": str(uuid.uuid4()), "kind": "failed_receipts", "detail": {"count": 1}}
    reports = [phone.report(events=[known], app_build=number) for number in range(10)]
    together = threading.Barrier(10)

    def send(report: Json) -> Json:
        together.wait()
        answer = sync_world.check_in(report, phone.session)
        assert answer.status_code == 200, answer.text
        return dict(answer.json())

    with ThreadPoolExecutor(10) as pool:
        answers = list(pool.map(send, reports))
    assert all(
        answer["report_counter"] >= report["report_counter"]
        for answer, report in zip(answers, reports, strict=True)
    )
    assert sync_world.rows("SELECT report_counter, app_build FROM device_report") == [(10, 9)]
    assert sync_world.one("SELECT count(*) FROM phone_event") == (1,)
