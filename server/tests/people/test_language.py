"""The member's language: the one route that changes it after the sign-in (S18, A11)."""

import uuid
from concurrent.futures import ThreadPoolExecutor

import httpx2
import psycopg
import pytest

from tests.conftest import ErrorBodyCheck
from tests.sync.conftest import Json, Sender, SyncWorld


def choose(
    world: SyncWorld,
    sender: Sender,
    body: object,
    key: str | None = None,
    headers: dict[str, str] | None = None,
) -> httpx2.Response:
    return world.client.put(
        "/v1/me/language",
        json=body,
        headers={
            "Idempotency-Key": key or str(uuid.uuid4()),
            **(sender.session if headers is None else headers),
        },
    )


def kept(world: SyncWorld, sender: Sender) -> tuple[str, list[tuple[object, ...]]]:
    """The member's language, and what the audit trail says of its changes."""
    member_id = sender.phone.member_id
    (language,) = world.one("SELECT language FROM member WHERE id = :id", id=member_id)
    return language, world.rows(
        "SELECT actor_id, subject_type, subject_id, device_id, outcome, detail FROM audit_event"
        " WHERE action = 'member.language_changed' AND subject_id = :id ORDER BY id",
        id=member_id,
    )


def entry(sender: Sender, was: str, now: str) -> tuple[object, ...]:
    member_id = sender.phone.member_id
    detail = {"from": was, "to": now}
    return (member_id, "member", member_id, sender.phone.device_id, "ok", detail)


def test_each_change_is_kept_and_written_down_once(sync_world: SyncWorld) -> None:
    phone, other = sync_world.senders[:2]
    for was, now in (("kn", "en"), ("en", "kn")):
        answer = choose(sync_world, phone, {"language": now})
        # This and nothing else: the phone reads no other field and no header.
        assert (answer.status_code, answer.json()) == (200, {"language": now})
        language, entries = kept(sync_world, phone)
        assert (language, entries[-1]) == (now, entry(phone, was, now))
    assert len(kept(sync_world, phone)[1]) == 2
    assert kept(sync_world, other) == ("kn", [])


def test_the_language_that_the_member_has_changes_nothing(sync_world: SyncWorld) -> None:
    """A phone that never heard the answer sends its choice again, under a new key."""
    phone = sync_world.senders[0]
    choose(sync_world, phone, {"language": "en"})
    before = sync_world.one(
        "SELECT to_jsonb(member) FROM member WHERE id = :id", id=phone.phone.member_id
    )
    for _ in range(3):
        answer = choose(sync_world, phone, {"language": "en"})
        assert (answer.status_code, answer.json()) == (200, {"language": "en"})
    assert before == sync_world.one(
        "SELECT to_jsonb(member) FROM member WHERE id = :id", id=phone.phone.member_id
    )
    assert kept(sync_world, phone) == ("en", [entry(phone, "kn", "en")])


def test_a_repeat_with_the_same_key_gets_the_first_answer(sync_world: SyncWorld) -> None:
    """Though the language is another one again by then."""
    phone = sync_world.senders[0]
    key = str(uuid.uuid4())
    first = choose(sync_world, phone, {"language": "en"}, key)
    choose(sync_world, phone, {"language": "kn"})
    again = choose(sync_world, phone, {"language": "en"}, key)
    assert (again.status_code, again.content) == (200, first.content)
    language, entries = kept(sync_world, phone)
    assert (language, len(entries)) == ("kn", 2)


def test_two_choices_at_one_moment_are_one_change(sync_world: SyncWorld) -> None:
    """The one that comes second waits for the first, and finds the language that it wants."""
    phone = sync_world.senders[0]
    member_id = phone.phone.member_id
    waits = (
        "SELECT count(*) FROM pg_stat_activity"
        " WHERE wait_event_type = 'Lock' AND datname = current_database()"
    )
    with psycopg.connect(sync_world.database.admin) as other, ThreadPoolExecutor(1) as pool:
        other.execute("UPDATE member SET language = 'en' WHERE id = %s", [member_id])
        second = pool.submit(choose, sync_world, phone, {"language": "en"})
        while sync_world.one(waits) == (0,):
            assert not second.done()
        other.commit()
        answer = second.result()
    assert (answer.status_code, answer.json()) == (200, {"language": "en"})
    assert kept(sync_world, phone) == ("en", [])


@pytest.mark.parametrize(
    ("body", "code"),
    [
        ({"language": "hi"}, "bad_language"),
        ({"language": "KN"}, "bad_language"),
        ({"language": None}, "bad_language"),
        ({"language": ["kn"]}, "bad_language"),
        ({}, "bad_language"),
        ({"language": "en", "theme": "dark"}, "invalid_request"),
        ([], "invalid_request"),
    ],
)
def test_anything_else_is_refused(
    sync_world: SyncWorld, standard_error: ErrorBodyCheck, body: Json, code: str
) -> None:
    phone = sync_world.senders[0]
    refused = choose(sync_world, phone, body)
    assert (refused.status_code, standard_error(refused.json())["code"]) == (422, code)
    assert kept(sync_world, phone) == ("kn", [])


def test_only_the_member_chooses(sync_world: SyncWorld, standard_error: ErrorBodyCheck) -> None:
    phone = sync_world.senders[0]

    def refusal(headers: dict[str, str]) -> tuple[int, str]:
        answer = choose(sync_world, phone, {"language": "en"}, headers=headers)
        return answer.status_code, standard_error(answer.json())["code"]

    assert refusal({}) == (401, "sign_in_required")
    assert refusal(phone.alone) == (401, "sign_in_required")
    sync_world.as_admin(
        "UPDATE member SET state = 'switched_off' WHERE id = %s", phone.phone.member_id
    )
    assert refusal(phone.session) == (403, "member_switched_off")
    assert kept(sync_world, phone) == ("kn", [])
