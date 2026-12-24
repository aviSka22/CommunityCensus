"""A held household enters the counts, and its ledger event can be derived again (PA-34, PA-51)."""

import hashlib
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime

import pytest
from sqlalchemy import text

from app.core.actor import Actor
from app.core.db import transaction
from app.modules.ledger import verify_chain
from app.modules.sync.release import Release, release
from tests.sync.conftest import Json, Sender, SyncWorld

SYSTEM = Actor("system")
AT = datetime(2026, 1, 31, 18, 30, 0, 42, tzinfo=UTC)
FIXED = """household-release-v1
00000000-0000-4000-8000-00000000000a
00000000-0000-4000-8000-00000000000b
signed_in_again

00000000-0000-4000-8000-00000000000c
2026-01-31T18:30:00.000042Z"""
REGISTER = ("household", "household_version", "person", "person_version", "household_release")


def held(sender: Sender, count: int) -> list[uuid.UUID]:
    """Households that came without a sign-in."""
    records = sender.records(count)
    answers = sender.answers(*records, headers=sender.alone)
    assert {answer["reason"] for answer in answers} == {"no_live_sign_in"}
    return [record.record_id for record in records]


def let_in(
    world: SyncWorld, ids: list[uuid.UUID], reasons: str = "no_live_sign_in", actor: Actor = SYSTEM
) -> list[uuid.UUID]:
    with transaction(world.engine) as db:
        return release(
            db, ids, held_for=reasons.split(), reason_code="signed_in_again", actor=actor,
            device_id=actor.device_id,
        )  # fmt: skip


def everything(world: SyncWorld) -> dict[str, list[Json]]:
    """Every row that a release could change."""
    return {
        table: [row[0] for row in world.rows(f"SELECT to_jsonb(t) FROM {table} t ORDER BY t")]
        for table in REGISTER
    }


def test_a_released_household_differs_in_four_things(sync_world: SyncWorld) -> None:
    """It counts from now on, with one version more. What the family said stays as it was."""
    phone = sync_world.senders[0]
    one, other = held(phone, 2)
    before = everything(sync_world)
    member = Actor("member", id=phone.phone.member_id, device_id=phone.phone.device_id)
    assert let_in(sync_world, [one], actor=member) == [one]

    now = {"status": "active", "hold_reason": None, "version": 2, "ledger_no": 3}
    after = everything(sync_world)
    assert (after["person"], after["person_version"]) == (
        before["person"],
        before["person_version"],
    )
    was = {row["id"]: row for row in before["household"]}
    assert {row["id"]: row for row in after["household"]} == {
        str(one): was[str(one)] | now,
        str(other): was[str(other)],
    }
    added = [row for row in after["household_version"] if row not in before["household_version"]]
    (first,) = [row for row in before["household_version"] if row["household_id"] == str(one)]
    (at,) = sync_world.one("SELECT to_jsonb(at) FROM ledger_entry WHERE ledger_no = 3")
    assert added == [
        {
            "household_id": str(one), "version": 2, "ledger_no": 3,
            "event_type": "household.released", "at": at, "data": first["data"] | now,
        }
    ]  # fmt: skip
    assert len(after["household_version"]) == len(before["household_version"]) + 1


def test_the_entry_of_a_release_is_derived_again_from_its_row(sync_world: SyncWorld) -> None:
    """With a person behind it and without one: that is what the rebuild of S43 does (PA-51)."""
    phone = sync_world.senders[0]
    ids = held(phone, 4)
    member = Actor("member", id=phone.phone.member_id, device_id=phone.phone.device_id)
    assert len(let_in(sync_world, ids[:1], actor=member)) == 1
    assert len(let_in(sync_world, ids[1:])) == 3
    with transaction(sync_world.engine) as db:
        rows = db.execute(
            text("""
                SELECT r.id, r.household_id, r.reason_code, r.released_by, r.device_id,
                    r.released_at, e.content_hash, e.subject_id, e.event_type, e.actor_type,
                    e.actor_id
                FROM household_release r JOIN ledger_entry e USING (ledger_no) ORDER BY ledger_no
            """)
        ).all()
        assert verify_chain(db) is None
    differences = [
        row.household_id
        for row in rows
        if Release(
            id=row.id,
            household_id=row.household_id,
            reason_code=row.reason_code,
            released_by=row.released_by,
            device_id=row.device_id,
            released_at=row.released_at,
        ).content_hash()
        != row.content_hash
    ]
    assert (len(rows), differences) == (4, [])
    assert {(row.subject_id == row.household_id, row.event_type) for row in rows} == {
        (True, "household.released")
    }
    assert [(row.actor_type, row.actor_id, row.released_by) for row in rows] == [
        ("member", member.id, member.id),
        *[("system", None, None)] * 3,
    ]


def test_the_text_of_a_release_never_changes() -> None:
    """Computed once by hand. If this fails, no stored release could be derived again."""
    one = Release(
        id=uuid.UUID("00000000-0000-4000-8000-00000000000A"),
        household_id=uuid.UUID("00000000-0000-4000-8000-00000000000B"),
        reason_code="signed_in_again",
        released_by=None,
        device_id=uuid.UUID("00000000-0000-4000-8000-00000000000C"),
        released_at=AT,
    )
    assert one.content_hash() == hashlib.sha256(FIXED.encode()).hexdigest()


def test_only_what_waits_for_this_reason_is_released(sync_world: SyncWorld) -> None:
    phone = sync_world.senders[0]
    waiting = held(phone, 2)
    counted = [record.record_id for record in phone.records(1)]
    phone.answers(sync_world.sent[-1])
    unreadable = phone.record(900, answers={"consent_count": None})
    phone.answers(unreadable, headers=phone.alone)
    before = everything(sync_world)
    others = [*counted, unreadable.record_id, uuid.uuid4()]
    assert let_in(sync_world, others) == []
    assert let_in(sync_world, waiting, reasons="member_inactive not_bound_phone") == []
    assert let_in(sync_world, []) == []
    assert everything(sync_world) == before

    assert let_in(sync_world, [*others, *waiting]) == sorted(waiting, key=str)
    # A second time there is nothing left to release.
    after = everything(sync_world)
    assert let_in(sync_world, waiting) == []
    assert everything(sync_world) == after


def test_a_release_happens_whole_or_not_at_all(sync_world: SyncWorld) -> None:
    ids = held(sync_world.senders[0], 3)
    before = everything(sync_world), sync_world.counts()

    class PowerCutError(Exception):
        pass

    def released_and_lost() -> None:
        with transaction(sync_world.engine) as db:
            assert len(
                release(
                    db, ids, held_for=["no_live_sign_in"], reason_code="signed_in_again",
                    actor=SYSTEM,
                )
            ) == 3  # fmt: skip
            raise PowerCutError

    with pytest.raises(PowerCutError):
        released_and_lost()
    assert (everything(sync_world), sync_world.counts()) == before


def test_two_releases_at_once_release_once(sync_world: SyncWorld) -> None:
    ids = held(sync_world.senders[0], 10)
    together = threading.Barrier(4)

    def go(order: int) -> int:
        together.wait()
        return len(let_in(sync_world, ids[::order]))

    with ThreadPoolExecutor(4) as pool:
        done = list(pool.map(go, (1, -1, 1, -1)))
    assert sorted(done) == [0, 0, 0, 10]
    assert sync_world.one("SELECT count(*), max(version) FROM household_version") == (20, 2)
    assert sync_world.one("SELECT count(*) FROM household_release") == (10,)
