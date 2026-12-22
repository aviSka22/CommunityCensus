"""Who may send, and whose records wait for a leader (sync-protocol.md section 7)."""

from collections.abc import Callable, Iterator

import pytest
from fastapi import Request
from fastapi.testclient import TestClient

from app.core.routes import declare, gated_router
from app.main import create_app
from tests.conftest import ErrorBodyCheck
from tests.sync.conftest import STORED_IN, Sender, SyncWorld

NOTHING = dict.fromkeys(STORED_IN, 0)
type Happening = Callable[[SyncWorld, Sender], None]
router = gated_router("/test", "test")


@router.get("/member")
@declare("member", write=False, repeat="none", no_audit_reason="A fixture of the tests.")
def for_member(request: Request) -> str:
    return str(request.state.caller.member_id)


def switch_off(world: SyncWorld, sender: Sender) -> None:
    world.as_admin("UPDATE member SET state = 'switched_off' WHERE id = %s", sender.phone.member_id)


def lock(world: SyncWorld, sender: Sender) -> None:
    world.as_admin("UPDATE member SET frozen = true WHERE id = %s", sender.phone.member_id)


def expire(world: SyncWorld, sender: Sender) -> None:
    world.as_admin(
        "UPDATE session SET ended_at = now(), end_reason = 'signed_out' WHERE member_id = %s",
        sender.phone.member_id,
    )


def replace(world: SyncWorld, sender: Sender) -> None:
    world.sign_in(sender.phone.member_id)


def lose(world: SyncWorld, sender: Sender) -> None:
    """The session is still there: only the phone's row says that it is lost."""
    world.as_admin("UPDATE device SET binding_state = 'lost' WHERE id = %s", sender.phone.device_id)


def lose_and_switch_off(world: SyncWorld, sender: Sender) -> None:
    lose(world, sender)
    switch_off(world, sender)


def nothing(world: SyncWorld, sender: Sender) -> None:
    """The member is signed in and all is well."""


@pytest.mark.parametrize(
    ("happened", "refusal", "held_for"),
    [
        (nothing, None, "no_live_sign_in"),
        (expire, "session_expired", "no_live_sign_in"),
        (switch_off, "member_switched_off", "member_inactive"),
        (lock, "frozen", "member_inactive"),
        (replace, "phone_replaced", "not_bound_phone"),
        (lose, "phone_lost", "not_bound_phone"),
        (lose_and_switch_off, "member_switched_off", "not_bound_phone"),
    ],
)
def test_what_a_phone_may_still_send_and_why_it_is_held(
    sync_world: SyncWorld,
    standard_error: ErrorBodyCheck,
    happened: Happening,
    refusal: str | None,
    held_for: str,
) -> None:
    """The session is refused with its state. On the credential everything goes, and is held."""
    sender = sync_world.senders[0]
    records = sender.records(3)
    happened(sync_world, sender)

    if refusal is None:
        (answer,) = sender.answers(records[0])
        assert (answer["answer"], "reason" in answer) == ("received", False)
    else:
        refused = sender.send(records[0])
        assert standard_error(refused.json())["code"] == refusal
        assert refused.status_code == (401 if refusal == "session_expired" else 403)
        assert sync_world.counts() == NOTHING

    on_credential = sender.answers(records[1], headers=sender.alone)
    # A session that counts goes before the credential, and one that does not hides nothing.
    both = sender.answers(records[2], headers={**sender.session, **sender.alone})
    held = [(answer["answer"], answer.get("reason")) for answer in (*on_credential, *both)]
    assert held == [("held", held_for), ("held", held_for) if refusal else ("received", None)]
    for answer, record in zip((*on_credential, *both), records[1:], strict=True):
        assert sync_world.signs_for(answer, record)
    assert sync_world.one(
        "SELECT s.auth_mode, s.arrival_hold_reason, r.answer, r.hold_reason, h.status,"
        " h.hold_reason, h.head_name IS NOT NULL FROM submission s"
        " JOIN receipt_log r USING (record_id) JOIN household h ON h.id = s.record_id"
        " WHERE s.record_id = :record_id",
        record_id=records[1].record_id,
    ) == ("credential", held_for, "held", held_for, "held", held_for, True)


@pytest.mark.parametrize(
    ("happened", "held_for"), [(lock, "member_inactive"), (expire, "no_live_sign_in")]
)
def test_twenty_records_of_a_locked_owner_and_of_an_expired_session(
    sync_world: SyncWorld, happened: Happening, held_for: str
) -> None:
    sender = sync_world.senders[0]
    records = sender.records(20)
    happened(sync_world, sender)
    answers = sender.answers(*records, headers=sender.alone)
    assert [(answer["answer"], answer["reason"]) for answer in answers] == [("held", held_for)] * 20
    assert all(
        sync_world.signs_for(answer, record)
        for answer, record in zip(answers, records, strict=True)
    )
    assert sync_world.counts()["household"] == 20


def test_what_cannot_be_read_waits_for_the_technical_team_first(sync_world: SyncWorld) -> None:
    """How it came is kept beside it, so that a rebuild with a better projector knows."""
    sender = sync_world.senders[0]
    record = sender.record(0, answers={"consent_count": None})
    (answer,) = sender.answers(record, headers=sender.alone)
    assert (answer["answer"], answer["reason"]) == ("held", "unreadable")
    assert sync_world.one("SELECT auth_mode, arrival_hold_reason FROM submission") == (
        "credential",
        "no_live_sign_in",
    )


def test_nobody_known_stores_nothing(sync_world: SyncWorld, standard_error: ErrorBodyCheck) -> None:
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    sync_world.as_admin("UPDATE session SET access_expires_at = now() - interval '1 second'")
    for headers in (
        {"X-App-Version": "1.4.2"},
        sender.session,
        {"X-Upload-Credential": "ccu_synthetic-credential-of-nobody"},
        # One secret in the place of another, and one that is in the right place but bare.
        {"X-Upload-Credential": sender.token},
        {"Authorization": f"Bearer {sender.credential}"},
        {"Authorization": sender.credential},
    ):
        answer = sender.send(record, headers=headers)
        assert answer.status_code == 401
        assert standard_error(answer.json())["code"] == "sign_in_required"
    assert sync_world.counts() == NOTHING


def test_the_credential_opens_no_other_route(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    app = create_app(sync_world.app.state.settings, extra=[router])
    with TestClient(app) as client:
        assert client.get("/v1/test/member", headers=sender.session).status_code == 200
        assert client.get("/v1/test/member", headers=sender.alone).status_code == 401


def test_sending_says_nothing_about_the_phone(sync_world: SyncWorld) -> None:
    """The rows of phone and session stay as they are, on either way in (PA-29, PA-32)."""
    sender = sync_world.senders[0]
    kept = "SELECT row_to_json(d)::text, row_to_json(s)::text FROM device d JOIN session s ON true"
    before = sync_world.rows(kept)
    one, two = sender.records(2)
    sender.answers(one)
    sender.answers(two, headers=sender.alone)
    assert sync_world.rows(kept) == before


@pytest.fixture(autouse=True)
def _every_household_has_its_receipt(sync_world: SyncWorld) -> Iterator[None]:
    yield
    counts = sync_world.counts()
    assert len({counts[table] for table in ("submission", "receipt_log", "household")}) == 1
