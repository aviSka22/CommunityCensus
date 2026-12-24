"""After a restore: its record, the new epoch, and what the phones are told then (S17, PA-25).

Most restores are made up here, by taking away what came after the copy. ``tests/recovery`` restores
a real one.
"""

import base64
import contextlib
import hashlib
import json
import secrets
import threading
import time
import uuid
from collections.abc import Callable, Iterator
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, replace
from datetime import UTC, datetime
from typing import Any, NamedTuple

import psycopg
import pytest
from pydantic import SecretStr
from sqlalchemy import event

from app.core.actor import SYSTEM, acting_as
from app.core.db import make_engine, transaction
from app.core.ops.runs import Run, database_time, write_row
from app.modules.ledger import append, verify_chain, verify_submissions
from app.modules.sync import resend
from app.modules.sync.markers import NoMarkerError
from app.modules.sync.pause import begin_pause, is_paused
from app.modules.sync.receipts import ReceiptSigner, resend_text
from app.modules.sync.resend import (
    LOSS_FOUND_LATE,
    Raised,
    RefusedError,
    keep_pause_outside,
    raise_epoch,
    record_restore,
)
from tests.databases import CensusDatabase, new_database, put_back
from tests.sync.conftest import (
    FIRST_MARKERS,
    OPERATOR,
    Json,
    Sender,
    SyncWorld,
    believes,
    lose_after,
    without_guards,
)  # fmt: skip
from tests.sync.offsite import Copies, markers, paused, settings_of

NO_STORE = "The off-site store does not answer or refuses (AccessDenied)"


@pytest.fixture
def copies(sync_world: SyncWorld) -> Copies:
    return Copies(sync_world.engine, settings_of(sync_world.database))


def restore(world: SyncWorld, run: Run) -> None:
    """As if the database had been made from this copy: all that came after it is gone."""
    lose_after(world.database, int(run.detail["highest_ledger_no"]))
    without_guards(
        world.database,
        "UPDATE ledger_head SET epoch = %(epoch)s",
        "DELETE FROM resend_instruction WHERE ledger_epoch > %(epoch)s",
        "DELETE FROM secured_marker WHERE published_at > %(at)s",
        # The row of a copy is written after the copy, so no copy ever holds its own.
        "DELETE FROM backup_run WHERE finished_at > %(at)s",
        epoch=run.detail["ledger_epoch"],
        at=run.started_at,
    )


def recorded(copies: Copies, run: Run) -> uuid.UUID:
    with acting_as(OPERATOR):
        return record_restore(
            copies.engine, copies.settings, str(run.manifest_key), copies.store
        ).id


def raised(copies: Copies, restore_id: uuid.UUID, reason: str = "restored_from_copy") -> Raised:
    with acting_as(OPERATOR):
        return raise_epoch(
            copies.engine, copies.settings, copies.signer,
            restore_id=restore_id, reason=reason, store=copies.store,
        )  # fmt: skip


def as_it_stands(world: SyncWorld) -> list[tuple[Any, ...]]:
    """All that a raise writes in the database."""
    return [
        world.one("SELECT epoch, last_no, last_entry_hash FROM ledger_head"),
        world.one("SELECT count(*), max(ledger_epoch) FROM resend_instruction"),
        world.one("SELECT value FROM config WHERE key = 'markers_paused'"),
        world.one("SELECT count(*) FROM audit_event"),
    ]


def refused(world: SyncWorld, copies: Copies, restore_id: uuid.UUID) -> str:
    """Why. Nothing was written into the database."""
    before = as_it_stands(world)
    with pytest.raises(RefusedError) as error:
        raised(copies, restore_id)
    assert as_it_stands(world) == before
    return str(error.value)


def key_of(epoch: int) -> str:
    return f"resend/test/{epoch}.json"


# What it is for


def test_a_phone_sends_again_what_the_restore_lost(sync_world: SyncWorld, copies: Copies) -> None:
    """The server's half of ``restore-and-resend``."""
    sender = sync_world.senders[0]
    kept, lost = sender.records(6), sender.records(4)
    before_the_copy = sender.answers(*kept)
    run = copies.make()
    copies.publish()
    sender.answers(*lost)
    restore(sync_world, run)
    told = raised(copies, recorded(copies, run))
    assert (told.ledger_epoch, told.floor) == (2, 6)

    (instruction,) = sender.check_in()["resend"]
    assert (instruction["ledger_epoch"], instruction["floor"]) == (2, 6)
    assert sync_world.signed(
        instruction, "census-resend-v1", 2, 6, instruction["issued_at"], instruction["key_id"]
    )
    again = [answer["receipt"] for answer in sender.answers(*lost)]
    # Number 7 is the entry that began the epoch.
    assert [(receipt["ledger_epoch"], receipt["ledger_no"]) for receipt in again] == [
        (2, 8), (2, 9), (2, 10), (2, 11),
    ]  # fmt: skip
    # A reply that was lost before the restore comes back as it was.
    assert [answer["receipt"] for answer in sender.answers(*kept)] == [
        answer["receipt"] for answer in before_the_copy
    ]
    held = dict(sync_world.rows("SELECT record_id, payload_hash FROM submission"))
    assert held == {record.record_id: record.payload_hash for record in (*kept, *lost)}
    with transaction(sync_world.engine) as db:
        assert (verify_chain(db), verify_submissions(db)) == (None, [])


def test_a_new_epoch_has_no_marker_until_its_first_copy(
    sync_world: SyncWorld, copies: Copies
) -> None:
    sender = sync_world.senders[0]
    sender.answers(*sender.records(4))
    copies.make()
    copies.publish()
    assert markers(copies.engine) == [(1, 4, "standin")]
    sender.answers(*sender.records(2))
    run = copies.make()
    copies.publish()
    restore(sync_world, run)
    raised(copies, recorded(copies, run))
    copies.publish()
    assert markers(copies.engine) == [(1, 4, "standin")]
    assert "secured" not in sender.check_in()

    copies.make()
    copies.publish()
    assert markers(copies.engine) == [(1, 4, "standin"), (2, 7, "standin")]
    assert sender.check_in()["secured"]["ledger_epoch"] == 2


# The record of the restore


def test_the_record_of_a_restore_is_that_of_its_copy(sync_world: SyncWorld, copies: Copies) -> None:
    sender = sync_world.senders[0]
    sender.answers(*sender.records(3))
    run = copies.make()
    restore(sync_world, run)
    restore_id = recorded(copies, run)
    assert sync_world.rows(
        "SELECT id, environment, result, checksum, manifest_key, detail FROM backup_run"
        " WHERE kind = 'restore'"
    ) == [
        (
            restore_id, "test", "verified", run.checksum, run.manifest_key,
            {"ledger_epoch": 1, "highest_ledger_no": 3,
             "highest_entry_hash": run.detail["highest_entry_hash"]},
        )
    ]  # fmt: skip


def other_manifest(copies: Copies, run: Run, **changes: object) -> None:
    key = str(run.manifest_key)
    copies.store.objects[key] = json.dumps(json.loads(copies.store.objects[key]) | changes).encode()


@pytest.mark.parametrize(
    ("change", "why"),
    [
        (
            lambda _world, copies, run: copies.store.objects.pop(run.manifest_key),
            "The off-site store has nothing under this key.",
        ),
        (
            lambda _world, copies, run: copies.store.objects.update({run.manifest_key: b"\xff{"}),
            "This is not the manifest of a copy.",
        ),
        (
            lambda _world, copies, run: copies.store.objects.update({run.manifest_key: b"[]"}),
            "This is not the manifest of a copy.",
        ),
        (
            lambda _world, copies, run: other_manifest(copies, run, environment="live"),
            "This is not a copy of this environment.",
        ),
        (
            lambda _world, copies, run: other_manifest(copies, run, format_version=2),
            "This is not a copy of this environment.",
        ),
        (
            lambda world, _copies, _run: world.raise_epoch(floor=5),
            "The ledger is in another epoch than this copy.",
        ),
        (
            # The database was made from an earlier copy than this one.
            lambda world, _copies, _run: lose_after(world.database, 4),
            "The ledger does not have the last entry of this copy.",
        ),
        (
            lambda _world, copies, _run: setattr(copies.store, "refuses", True),
            f"{NO_STORE}.",
        ),
    ],
)
def test_a_manifest_that_does_not_tell_of_this_database(
    sync_world: SyncWorld,
    copies: Copies,
    change: Callable[[SyncWorld, Copies, Run], object],
    why: str,
) -> None:
    sender = sync_world.senders[0]
    sender.answers(*sender.records(5))
    run = copies.make()
    change(sync_world, copies, run)
    with pytest.raises(RefusedError) as error:
        recorded(copies, run)
    assert str(error.value) == why
    assert sync_world.one("SELECT count(*) FROM backup_run WHERE kind = 'restore'") == (0,)


# The floor


def restored_as_it_is(world: SyncWorld, copies: Copies) -> uuid.UUID:
    """A copy of the server as it is, restored and recorded. That loses nothing."""
    run = copies.make()
    restore(world, run)
    return recorded(copies, run)


def a_restore(world: SyncWorld, copies: Copies) -> uuid.UUID:
    """Five households, three more after the copy, and the copy restored and recorded."""
    sender = world.senders[0]
    sender.answers(*sender.records(5))
    run = copies.make()
    sender.answers(*sender.records(3))
    restore(world, run)
    return recorded(copies, run)


def test_the_floor_is_what_the_restore_left(sync_world: SyncWorld, copies: Copies) -> None:
    """``floor-is-head``: not what the ledger has at the time of the raise."""
    restore_id = a_restore(sync_world, copies)
    with acting_as(SYSTEM), transaction(sync_world.engine) as db:
        append(db, "audit.checkpoint", subject_id=None, content_hash="ab" * 32, actor=SYSTEM)
    assert raised(copies, restore_id).floor == 5
    assert sync_world.one("SELECT epoch, last_no FROM ledger_head") == (2, 7)


def test_a_receipt_that_was_given_since_ends_the_raise(
    sync_world: SyncWorld, copies: Copies
) -> None:
    """Its number may be the one of a household that was lost. No floor could tell the two apart."""
    restore_id = a_restore(sync_world, copies)
    sender = sync_world.senders[1]
    sender.answers(*sender.records(1))
    said = refused(sync_world, copies, restore_id)
    assert said.startswith("There are receipts above the last entry that this restore left.")
    assert "do not restore again: they would be lost." in said
    assert list(copies.store.objects) == [
        key for key in copies.store.objects if key.startswith("nightly/")
    ]


def test_the_advice_of_that_refusal_loses_nothing(sync_world: SyncWorld, copies: Copies) -> None:
    """A copy of the server as it is, recorded, and the epoch raised from it. Its own row in this
    database says that nothing was restored from it, so its end is no floor."""
    first, second = sync_world.senders[:2]
    kept = sends(first, 3)
    run = copies.make()
    lost = first.records(2)
    given = kept + [answer["receipt"] for answer in first.answers(*lost)]
    restore(sync_world, run)
    restore_id = recorded(copies, run)
    since = sends(second, 3)
    assert "make a copy now, record that one" in refused(sync_world, copies, restore_id)

    told = raised(copies, recorded(copies, copies.make()))
    assert (told.ledger_epoch, told.floor) == (2, 0)
    assert told.why_lower == (
        "The recorded copy was made of this very database, so nothing was restored from it, and it"
        " does not say what the server had lost before. So phones send again everything that they"
        " still have."
    )
    assert believed(sync_world, given + since) == []
    assert held(sync_world, given + since) == kept + since
    assert {answer["answer"] for answer in first.answers(*lost)} == {"received"}


def test_the_record_of_another_copy_is_refused_too(sync_world: SyncWorld, copies: Copies) -> None:
    """With the lower floor, records that the server holds would be sent again and never marked."""
    sender = sync_world.senders[0]
    sender.answers(*sender.records(3))
    earlier = copies.make()
    sender.answers(*sender.records(2))
    restore(sync_world, copies.make())
    assert "If it was another copy" in refused(sync_world, copies, recorded(copies, earlier))


def test_a_restore_that_nobody_recorded(sync_world: SyncWorld, copies: Copies) -> None:
    sync_world.senders[0].answers(*sync_world.senders[0].records(1))
    copy = copies.make()
    why = "There is no record of this restore. ops/sync/record-restore makes it."
    assert refused(sync_world, copies, uuid.uuid4()) == why
    # A copy is no restore, and that of another environment is not this server's.
    assert refused(sync_world, copies, copy.id) == why
    elsewhere = Run("restore", "live", database_time(copies.engine), detail=copy.detail)
    write_row(copies.engine, elsewhere)
    assert refused(sync_world, copies, elsewhere.id) == why


def test_a_ledger_that_is_not_the_one_of_the_record(sync_world: SyncWorld, copies: Copies) -> None:
    restore_id = a_restore(sync_world, copies)
    lose_after(sync_world.database, 4)
    assert refused(sync_world, copies, restore_id) == (
        "The ledger does not have the last entry that this restore left."
    )


def test_a_restore_to_a_point_in_time_needs_no_copy(sync_world: SyncWorld, copies: Copies) -> None:
    """S44 writes such a record from the entry that was the last one at the chosen time."""
    sender = sync_world.senders[0]
    sender.answers(*sender.records(4))
    lose_after(sync_world.database, 3)
    (entry_hash,) = sync_world.one("SELECT last_entry_hash FROM ledger_head")
    run = Run("restore", "test", database_time(copies.engine))
    run.detail = {"ledger_epoch": 1, "highest_ledger_no": 3, "highest_entry_hash": entry_hash}
    write_row(copies.engine, run)
    assert raised(copies, run.id, "restored_to_time").floor == 3


def test_a_server_that_had_nothing_yet(sync_world: SyncWorld, copies: Copies) -> None:
    run = Run("restore", "test", database_time(copies.engine))
    run.detail = {"ledger_epoch": 1, "highest_ledger_no": 0, "highest_entry_hash": "0" * 64}
    write_row(copies.engine, run)
    told = raised(copies, run.id)
    assert (told.ledger_epoch, told.floor) == (2, 0)
    assert sync_world.one("SELECT epoch, last_no FROM ledger_head") == (2, 1)


def test_an_older_copy_after_a_newer_one(sync_world: SyncWorld, copies: Copies) -> None:
    """The epoch between began above the end of the older one."""
    sends(sync_world.senders[0], 3)
    older = copies.make()
    sends(sync_world.senders[0], 2)
    newer = copies.make()
    floors = []
    for run in (newer, older):
        restore(sync_world, run)
        floors.append(raised(copies, recorded(copies, run)).floor)
    assert floors == [5, 3]


class WholeCopy(NamedTuple):
    """The database of that moment, and the record of the copy."""

    database: CensusDatabase
    run: Run


@contextlib.contextmanager
def whole_copy(world: SyncWorld, copies: Copies) -> Iterator[WholeCopy]:
    nobody_connected(world)
    with new_database(world.database) as database:
        yield WholeCopy(database, copies.make())


def restored(world: SyncWorld, copies: Copies, copy: WholeCopy) -> Raised:
    """This one also brings back what an earlier restore has taken away."""
    nobody_connected(world)
    put_back(world.database, copy.database)
    return raised(copies, recorded(copies, copy.run))


def nobody_connected(world: SyncWorld) -> None:
    world.engine.dispose()
    world.app.state.engine.dispose()


def sends(sender: Sender, count: int) -> list[Json]:
    """New households. The receipts that the phone gets for them."""
    return [answer["receipt"] for answer in sender.answers(*sender.records(count))]


def believed(world: SyncWorld, receipts: list[Json]) -> list[Json]:
    """Those which a phone still believes when it has heard of every restore."""
    told = world.senders[0].check_in()["resend"]
    return [receipt for receipt in receipts if believes(told, receipt)]


def held(world: SyncWorld, receipts: list[Json]) -> list[Json]:
    """Those whose household stands in the ledger under this number."""
    there = set(world.rows("SELECT ledger_no, record_id, payload_hash FROM submission"))
    return [
        one
        for one in receipts
        if (one["ledger_no"], uuid.UUID(one["record_id"]), one["payload_hash"]) in there
    ]


def test_what_an_epoch_gave_that_the_later_copy_never_had(
    sync_world: SyncWorld, copies: Copies
) -> None:
    """The later of two copies is restored after the earlier one. Under numbers that it has too, the
    epoch between gave receipts for five other households."""
    first, second = sync_world.senders[:2]
    from_before = sends(first, 3)
    with whole_copy(sync_world, copies) as earlier:
        from_before += sends(first, 6)
        with whole_copy(sync_world, copies) as later:
            one = restored(sync_world, copies, earlier)
            assert (one.floor, one.why_lower) == (3, None)
            between = second.records(5)
            given = [answer["receipt"] for answer in second.answers(*between)]
            assert {receipt["ledger_epoch"] for receipt in given} == {2}
            assert [receipt["ledger_no"] for receipt in given] == [5, 6, 7, 8, 9]
            two = restored(sync_world, copies, later)
    assert (two.ledger_epoch, two.floor) == (3, 3)
    assert two.why_lower == (
        "The restored ledger ends at 9. It is from before an epoch that began after 3, and has"
        " nothing of what phones received in that epoch. So they send again everything above 3."
    )
    assert sync_world.one(
        "SELECT detail FROM audit_event WHERE action = 'ledger.epoch_raised'"
    ) == ({"ledger_epoch": 3, "floor": 3, "put_back": 1},)

    # Its phone learns at once that they are lost, and sends them again.
    assert held(sync_world, given) == believed(sync_world, given) == []
    answers = second.answers(*between)
    assert [answer["answer"] for answer in answers] == ["received"] * 5
    # What the later copy has beyond the earlier one costs one more answer.
    assert believed(sync_world, from_before) == from_before[:3]
    assert held(sync_world, from_before) == from_before


def test_the_lowest_floor_of_all_that_a_restore_removed(
    sync_world: SyncWorld, copies: Copies
) -> None:
    """Four restores, one after the other. Of the copies one is from the epoch between, whose floor
    is the higher one. Whatever a phone believes then is in the ledger."""
    first, second, third = sync_world.senders[:3]
    given = sends(first, 3)
    with whole_copy(sync_world, copies) as oldest:
        given += sends(first, 6)
        with whole_copy(sync_world, copies) as newest:
            raises = [restored(sync_world, copies, oldest)]
            given += sends(second, 2)
            with whole_copy(sync_world, copies) as between:
                given += sends(second, 2)
                for copy in (between, newest, between):
                    raises.append(restored(sync_world, copies, copy))
                    there = held(sync_world, given)
                    assert all(receipt in there for receipt in believed(sync_world, given))
                    given += sends(third, 2)
    assert [(told.ledger_epoch, told.floor) for told in raises] == [(2, 3), (3, 6), (4, 3), (5, 3)]
    assert [told.why_lower is None for told in raises] == [True, True, False, False]


def shown_by_a_phone(world: SyncWorld, _copies: Copies, lost: Json) -> None:
    world.senders[0].check_in(trim_due=[lost])


def seen_in_the_copy(_world: SyncWorld, copies: Copies, _lost: Json) -> None:
    with pytest.raises(NoMarkerError):
        copies.publish()


@pytest.mark.parametrize("proved", [shown_by_a_phone, seen_in_the_copy])
def test_a_loss_that_nobody_told_until_it_was_proved(
    sync_world: SyncWorld, copies: Copies, proved: Callable[[SyncWorld, Copies, Json], None]
) -> None:
    """The last two of four entries got lost, and other households have their numbers. No copy and
    no epoch says where the two histories part, so every phone sends again what it still has."""
    first, second = sync_world.senders[:2]
    households = first.records(4)
    given = [answer["receipt"] for answer in first.answers(*households)]
    copies.make()
    sync_world.lose_after(2)
    sends(second, 3)
    proved(sync_world, copies, given[3])
    assert paused(copies.engine)

    told = raised(copies, restored_as_it_is(sync_world, copies))
    assert (told.ledger_epoch, told.floor) == (2, 0)
    assert told.why_lower == (
        "The server had lost entries that nobody told it of, and went on. Nobody knows which of its"
        " receipts are still true. So phones send again everything that they still have."
    )
    assert believed(sync_world, given) == []
    # What the server has costs one more answer. The two others are there again.
    answers = first.answers(*households)
    assert [answer["answer"] for answer in answers] == ["already_held"] * 2 + ["received"] * 2
    again = [answer["receipt"] for answer in answers]
    assert held(sync_world, again) == believed(sync_world, again) == again

    # Now every phone has heard of it, and the next floor is the end of a copy once more.
    restore_id = a_restore(sync_world, copies)
    (end,) = sync_world.one("SELECT last_no FROM ledger_head")
    told = raised(copies, restore_id)
    assert (told.floor, told.why_lower) == (end, None)


def test_one_proof_speaks_for_every_loss(sync_world: SyncWorld, copies: Copies) -> None:
    """The ledger went back twice, the first time further. Only the second loss is proved."""
    first, second, third = sync_world.senders[:3]
    given = sends(first, 4)
    sync_world.lose_after(1)
    between = sends(second, 5)
    sync_world.lose_after(4)
    given += between + sends(third, 4)
    shown_by_a_phone(sync_world, copies, between[-1])
    assert raised(copies, restored_as_it_is(sync_world, copies)).floor == 0
    assert believed(sync_world, given) == []


@pytest.mark.parametrize(
    ("floors", "paused_in", "counts"),
    [
        ({}, {1}, True),
        # Only a floor of 0 tells the phones of a loss that nobody can place.
        ({2: 0}, {1}, False),
        ({2: 5}, {1}, True),
        ({2: 0, 3: 7}, {1}, False),
        # A pause in the very epoch that such a floor began is a new loss.
        ({2: 0}, {2}, True),
        ({2: 0, 3: 7}, {2}, True),
        ({2: 0, 3: 0}, {1, 2}, False),
    ],
)
def test_until_when_a_pause_in_the_store_counts(
    copies: Copies, floors: dict[int, int], paused_in: set[int], counts: bool
) -> None:
    for epoch, floor in floors.items():
        signed = copies.signer.resend(ledger_epoch=epoch, floor=floor, issued_at=datetime.now(UTC))
        kept = resend._Kept(environment="test", reason_code="restored_from_copy", **asdict(signed))
        copies.store.objects[key_of(epoch)] = kept.model_dump_json().encode()
    for epoch in paused_in:
        copies.store.objects[f"resend/test/paused-{epoch}.json"] = b"{}"
    assert resend._Outside(copies.store, "test", copies.signer).all().knows_of_a_loss is counts


def test_a_pause_that_nobody_can_read_counts(sync_world: SyncWorld) -> None:
    sync_world.without_guards("DELETE FROM config WHERE key = 'markers_paused'")
    with transaction(sync_world.engine) as db:
        assert is_paused(db)


def test_why_nothing_is_restored_a_second_time(sync_world: SyncWorld, copies: Copies) -> None:
    """The shortest life in which that loses a household: one copy, its restore without a raise, one
    household since, and its phone is gone. What the refusal asks for keeps it."""
    phone = sync_world.senders[0]
    sends(phone, 1)
    with whole_copy(sync_world, copies) as copy:
        nobody_connected(sync_world)
        put_back(sync_world.database, copy.database)
        (since,) = sends(phone, 1)
        said = refused(sync_world, copies, recorded(copies, copy.run))
        assert "do not restore again: they would be lost" in said
        assert raised(copies, recorded(copies, copies.make())).floor == 0
        assert held(sync_world, [since]) == [since]
        # And this is what it forbids. No copy has the household either.
        restored(sync_world, copies, copy)
        assert held(sync_world, [since]) == []


def test_a_loss_that_is_proved_after_the_raise(sync_world: SyncWorld, copies: Copies) -> None:
    """Nobody knew of it, so the first floor was too high. One proof is enough to put that right."""
    first, second = sync_world.senders[:2]
    given = sends(first, 4)
    sync_world.lose_after(2)
    given += sends(second, 3)
    assert raised(copies, restored_as_it_is(sync_world, copies)).floor == 5
    assert len(held(sync_world, given)) == 5
    assert believed(sync_world, given) == given
    shown_by_a_phone(sync_world, copies, given[2])
    assert paused(copies.engine)
    assert raised(copies, restored_as_it_is(sync_world, copies)).floor == 0
    assert believed(sync_world, given) == []


def test_a_loss_that_only_a_person_knows_of(sync_world: SyncWorld, copies: Copies) -> None:
    """No phone has shown it yet. The one who raises the epoch says it."""
    first, second = sync_world.senders[:2]
    given = sends(first, 4)
    sync_world.lose_after(2)
    given += sends(second, 3)
    told = raised(copies, restored_as_it_is(sync_world, copies), LOSS_FOUND_LATE)
    assert (told.floor, told.why_lower is None) == (0, False)
    assert believed(sync_world, given) == []
    assert sync_world.one("SELECT reason_code FROM resend_instruction") == (LOSS_FOUND_LATE,)


def keep_outside(copies: Copies) -> None:
    """As the job of the markers does it every quarter of an hour."""
    keep_pause_outside(copies.engine, copies.settings, copies.store)


def test_a_restore_does_not_make_the_server_forget_a_loss(
    sync_world: SyncWorld, copies: Copies
) -> None:
    """The copy is from before the loss, and ends above the last entry that was kept. So the server
    has given two of its numbers to other households since, and the copy says nothing of that."""
    first, second = sync_world.senders[:2]
    households = first.records(4)
    given = [answer["receipt"] for answer in first.answers(*households)]
    with whole_copy(sync_world, copies) as from_before:
        sync_world.lose_after(2)
        others = second.records(3)
        since = [answer["receipt"] for answer in second.answers(*others)]
        assert [receipt["ledger_no"] for receipt in since] == [3, 4, 5]
        shown_by_a_phone(sync_world, copies, given[3])
        keep_outside(copies)
        told = restored(sync_world, copies, from_before)
    assert (told.ledger_epoch, told.floor) == (2, 0)
    assert told.why_lower is not None
    assert believed(sync_world, given + since) == []
    assert {answer["answer"] for answer in first.answers(*households)} == {"already_held"}
    assert {answer["answer"] for answer in second.answers(*others)} == {"received"}


def test_a_loss_is_told_once(sync_world: SyncWorld, copies: Copies) -> None:
    """A floor of 0 tells the phones of every loss before it, and what stands outside of an earlier
    one lowers no later floor."""

    def pause(epoch: int) -> None:
        with transaction(sync_world.engine) as db:
            assert begin_pause(db, epoch=epoch, by="synthetic")
        keep_outside(copies)

    pause(1)
    told = [
        raised(copies, a_restore(sync_world, copies)),
        raised(copies, a_restore(sync_world, copies)),
    ]
    # Numbers 6 and 12 began the epochs.
    assert [(one.ledger_epoch, one.floor) for one in told] == [(2, 0), (3, 11)]
    pause(3)
    # The copy that is restored now knows nothing of this one.
    sync_world.end_pause()
    assert raised(copies, a_restore(sync_world, copies)).floor == 0


def test_a_pause_stands_outside_once_for_each_epoch(sync_world: SyncWorld, copies: Copies) -> None:
    keep_outside(copies)
    assert copies.store.asked == 0
    with transaction(sync_world.engine) as db:
        begin_pause(db, epoch=1, by="synthetic")
    keep_outside(copies)
    assert {key: json.loads(content) for key, content in copies.store.objects.items()} == {
        "resend/test/paused-1.json": {
            "format_version": 1, "environment": "test", "ledger_epoch": 1,
        }
    }  # fmt: skip
    # It is looked for each time, and never written again.
    copies.store.objects["resend/test/paused-1.json"] = b"what people wrote beside it"
    keep_outside(copies)
    assert copies.store.objects["resend/test/paused-1.json"] == b"what people wrote beside it"
    # A server without such a store has nobody to tell.
    no_store = copies.settings.model_copy(update={"offsite_bucket": None})
    keep_pause_outside(copies.engine, no_store, copies.store)
    assert copies.store.asked == 3


@pytest.mark.parametrize("name", ["paused-.json", "paused-one.json", "paused-01.json", "paused-1"])
def test_something_else_beside_the_instructions_ends_the_raise(
    sync_world: SyncWorld, copies: Copies, name: str
) -> None:
    restore_id = a_restore(sync_world, copies)
    copies.store.objects[f"resend/test/{name}"] = b"{}"
    assert (
        refused(sync_world, copies, restore_id)
        == f"The object resend/test/{name} is no instruction."
    )


def test_a_reason_that_nobody_knows(sync_world: SyncWorld, copies: Copies) -> None:
    restore_id = a_restore(sync_world, copies)
    with pytest.raises(RefusedError, match="The reason is one of: restored_from_copy, "):
        raised(copies, restore_id, "synthetic")
    assert sync_world.one("SELECT epoch FROM ledger_head") == (1,)


# The epoch


def test_no_epoch_ever_comes_twice(sync_world: SyncWorld, copies: Copies) -> None:
    """``same-copy-twice``: the copy knows nothing of the epoch that the first raise began."""
    first, second = sync_world.senders[:2]
    first.answers(*first.records(4))
    run = copies.make()
    lost_first = first.records(2)
    first.answers(*lost_first)
    restore(sync_world, run)
    one = raised(copies, recorded(copies, run))
    lost_second = second.records(3)
    first.answers(*lost_first)
    second.answers(*lost_second)

    restore(sync_world, run)
    assert sync_world.one("SELECT epoch, last_no FROM ledger_head") == (1, 4)
    assert sync_world.rows("SELECT * FROM resend_instruction") == []
    two = raised(copies, recorded(copies, run))
    assert [(told.ledger_epoch, told.floor) for told in (one, two)] == [(2, 4), (3, 4)]
    assert sync_world.rows(
        "SELECT ledger_epoch, floor, signature FROM resend_instruction ORDER BY 1"
    ) == [(2, 4, one.signature), (3, 4, two.signature)]

    # A phone that missed both hears both, the oldest first. One that has the first hears the other.
    def heard(ledger_epoch: int) -> list[int]:
        answer = first.check_in(markers=FIRST_MARKERS | {"ledger_epoch": ledger_epoch})
        return [instruction["ledger_epoch"] for instruction in answer["resend"]]

    assert [heard(epoch) for epoch in (1, 2, 3)] == [[2, 3], [3], []]
    again = [answer["receipt"] for answer in second.answers(*lost_second)]
    assert {receipt["ledger_epoch"] for receipt in again} == {3}


def test_the_next_restore_begins_the_next_epoch(sync_world: SyncWorld, copies: Copies) -> None:
    """Of a copy that knows the epoch before."""
    first = raised(copies, a_restore(sync_world, copies))
    second = raised(copies, a_restore(sync_world, copies))
    assert (first.ledger_epoch, second.ledger_epoch) == (2, 3)
    assert sync_world.rows(
        "SELECT detail FROM audit_event WHERE action = 'ledger.epoch_raised' ORDER BY id"
    ) == [
        ({"ledger_epoch": 2, "floor": 5, "put_back": 0},),
        ({"ledger_epoch": 3, "floor": 11, "put_back": 0},),
    ]


def test_a_restore_has_one_raise(sync_world: SyncWorld, copies: Copies) -> None:
    restore_id = a_restore(sync_world, copies)
    raised(copies, restore_id)
    assert refused(sync_world, copies, restore_id) == (
        "The epoch was raised after this restore already."
    )
    assert key_of(3) not in copies.store.objects


def test_two_raises_at_once(sync_world: SyncWorld, copies: Copies) -> None:
    restore_id = a_restore(sync_world, copies)
    both_ask = threading.Barrier(2)

    def wait_for_the_other() -> None:
        """The one that has the ledger waits in vain, because the other waits for the ledger."""
        with contextlib.suppress(threading.BrokenBarrierError):
            both_ask.wait(0.5)

    copies.store.meanwhile = wait_for_the_other

    def attempt() -> str:
        try:
            return f"epoch {raised(copies, restore_id).ledger_epoch}"
        except RefusedError as error:
            return str(error)

    with ThreadPoolExecutor(2) as pool:
        said = [one.result() for one in [pool.submit(attempt) for _ in range(2)]]
    assert sorted(said) == ["The epoch was raised after this restore already.", "epoch 2"]


# The off-site store


@pytest.mark.parametrize("call", [1, 2, 3, 4])
def test_a_store_that_cannot_be_asked_ends_the_raise(
    sync_world: SyncWorld, copies: Copies, call: int
) -> None:
    """While it lists the instructions, reads the older one, takes the new one or gives it back."""
    sender = sync_world.senders[0]
    sender.answers(*sender.records(2))
    run = copies.make()
    raised(copies, recorded(copies, run))
    restore(sync_world, run)
    restore_id = recorded(copies, run)
    calls = iter(range(1, 5))
    copies.store.meanwhile = lambda: setattr(copies.store, "refuses", next(calls) == call)
    assert refused(sync_world, copies, restore_id).startswith(f"{NO_STORE}. Without it nobody")

    copies.store.meanwhile = lambda: None
    copies.store.refuses = False
    # What came as far as the store counts as begun, because nobody can tell who read it there.
    assert raised(copies, restore_id).ledger_epoch == (4 if call == 4 else 3)


def test_a_store_that_keeps_something_else(sync_world: SyncWorld, copies: Copies) -> None:
    restore_id = a_restore(sync_world, copies)

    def spoil() -> None:
        if key_of(2) in copies.store.objects:
            copies.store.objects[key_of(2)] = b"{}"

    copies.store.meanwhile = spoil
    assert refused(sync_world, copies, restore_id) == (
        "The off-site store did not keep the instruction as it was written."
    )


def test_a_store_that_takes_its_time(sync_world: SyncWorld, copies: Copies) -> None:
    """Everywhere else the database ends a transaction in which nothing happens for a minute."""
    restore_id = a_restore(sync_world, copies)
    in_a_hurry = make_engine(sync_world.database.app, pool_size=1)

    @event.listens_for(in_a_hurry, "connect")
    def sooner(connection: psycopg.Connection, _record: object) -> None:
        connection.execute("SET idle_in_transaction_session_timeout = 50")
        connection.commit()

    copies.store.meanwhile = lambda: time.sleep(0.2)
    try:
        assert raised(replace(copies, engine=in_a_hurry), restore_id).ledger_epoch == 2
    finally:
        in_a_hurry.dispose()


def told_by(signer: ReceiptSigner, copies: Copies, epoch: int = 2, **changes: object) -> bytes:
    """An instruction as its object says it."""
    issued_at = database_time(copies.engine)
    signed = signer.resend(ledger_epoch=epoch, floor=1, issued_at=issued_at)
    return json.dumps(
        {
            "format_version": 1, "environment": "test", "ledger_epoch": epoch, "floor": 1,
            "issued_at": issued_at.isoformat(), "key_id": signed.key_id,
            "signature": signed.signature, "reason_code": "restored_from_copy",
        } | changes
    ).encode()  # fmt: skip


@pytest.mark.parametrize(
    ("content", "why"),
    [
        (lambda _copies: b"{", "is no instruction."),
        (lambda _copies: b"[]", "is no instruction."),
        (lambda copies: told_by(copies.signer, copies, format_version=2), "is no instruction."),
        (lambda copies: told_by(copies.signer, copies, ledger_epoch="2"), "is no instruction."),
        (lambda copies: told_by(copies.signer, copies, floor=2), "of this server."),
        (lambda copies: told_by(copies.signer, copies, epoch=3), "of this server."),
        (lambda copies: told_by(copies.signer, copies, environment="live"), "of this server."),
    ],
)
def test_an_object_that_is_no_instruction_ends_the_raise(
    sync_world: SyncWorld, copies: Copies, content: Callable[[Copies], bytes], why: str
) -> None:
    restore_id = a_restore(sync_world, copies)
    copies.store.objects[key_of(2)] = content(copies)
    said = refused(sync_world, copies, restore_id)
    assert said.startswith(f"The object {key_of(2)} is no instruction")
    assert said.endswith(why)


def test_an_instruction_of_an_earlier_key_stays(sync_world: SyncWorld, copies: Copies) -> None:
    """The server has only its present key. The phones know the earlier one, and check it."""
    restore_id = a_restore(sync_world, copies)
    earlier = ReceiptSigner(SecretStr(base64.b64encode(secrets.token_bytes(32)).decode()))
    copies.store.objects[key_of(2)] = told_by(earlier, copies)
    told = raised(copies, restore_id)
    # Its floor counts like that of any other.
    assert (told.ledger_epoch, told.floor) == (3, 1)
    assert sync_world.rows("SELECT ledger_epoch, key_id FROM resend_instruction ORDER BY 1") == [
        (2, earlier.key_id), (3, copies.signer.key_id),
    ]  # fmt: skip


def test_the_store_of_another_server(sync_world: SyncWorld, copies: Copies) -> None:
    raised(copies, a_restore(sync_world, copies))
    restore_id = a_restore(sync_world, copies)
    why = (
        "The off-site store does not hold the instruction of epoch 2 as the database does."
        " Is it the store of this server?"
    )
    right = copies.store.objects.pop(key_of(2))
    assert refused(sync_world, copies, restore_id) == why
    copies.store.objects[key_of(2)] = told_by(copies.signer, copies)
    assert refused(sync_world, copies, restore_id) == why
    copies.store.objects[key_of(2)] = right
    assert raised(copies, restore_id).ledger_epoch == 3


def test_a_raise_that_broke_off_after_the_store(
    sync_world: SyncWorld, copies: Copies, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The epoch that it began outside is never used for something else."""
    restore_id = a_restore(sync_world, copies)
    before = as_it_stands(sync_world)

    def break_off(*_given: object, **_named: object) -> None:
        raise ConnectionResetError

    with monkeypatch.context() as broken:
        broken.setattr(resend, "begin_epoch", break_off)
        with pytest.raises(ConnectionResetError):
            raised(copies, restore_id)
    assert as_it_stands(sync_world) == before
    assert key_of(2) in copies.store.objects
    assert raised(copies, restore_id).ledger_epoch == 3
    assert sync_world.rows("SELECT ledger_epoch, floor FROM resend_instruction ORDER BY 1") == [
        (2, 5), (3, 5),
    ]  # fmt: skip


# What it leaves


def test_the_raise_ends_a_pause(sync_world: SyncWorld, copies: Copies) -> None:
    """The pause stands in the copy too, when the loss was found before the copy was made."""
    sender = sync_world.senders[0]
    sender.answers(*sender.records(5))
    with transaction(sync_world.engine) as db:
        assert begin_pause(db, epoch=1, by="synthetic")
    run = copies.make()
    restore(sync_world, run)
    assert paused(copies.engine)
    raised(copies, recorded(copies, run))
    assert not paused(copies.engine)
    assert sync_world.one("SELECT updated_by FROM config WHERE key = 'markers_paused'") == (
        "raise_epoch",
    )
    copies.make()
    copies.publish()
    assert markers(copies.engine) == [(2, 6, "standin")]


def test_what_is_written_down(sync_world: SyncWorld, copies: Copies) -> None:
    told = raised(copies, a_restore(sync_world, copies))
    text_of_it = resend_text(ledger_epoch=2, floor=5, issued_at=told.issued_at, key_id=told.key_id)
    assert sync_world.one(
        "SELECT epoch, event_type, subject_id, content_hash, actor_type FROM ledger_entry"
        " WHERE ledger_no = 6"
    ) == (
        2, "ledger.epoch_raised", None, hashlib.sha256(text_of_it.encode()).hexdigest(),
        "technical",
    )  # fmt: skip
    with transaction(sync_world.engine) as db:
        assert verify_chain(db) is None
    assert sync_world.one(
        "SELECT actor_type, actor_label, outcome, reason_code, detail FROM audit_event"
        " WHERE action = 'ledger.epoch_raised'"
    ) == (
        "technical", OPERATOR.label, "ok", "restored_from_copy",
        {"ledger_epoch": 2, "floor": 5, "put_back": 0},
    )  # fmt: skip
    kept: Json = json.loads(copies.store.objects[key_of(2)])
    assert kept == {
        "format_version": 1, "environment": "test", "ledger_epoch": 2, "floor": 5,
        "issued_at": kept["issued_at"], "key_id": told.key_id, "signature": told.signature,
        "reason_code": "restored_from_copy",
    }  # fmt: skip
    assert sync_world.signed(kept, "census-resend-v1", 2, 5, kept["issued_at"], kept["key_id"])
