"""The nightly reconciliation: a whole register balances, and every planted loss is named (S17)."""

import uuid
from collections.abc import Callable
from typing import Any

import pytest
from sqlalchemy import event

from app.core.actor import SYSTEM, acting_as
from app.core.db import transaction
from app.core.settings import ConfigTable
from app.modules.sync import reconcile as module
from app.modules.sync.reconcile import ReconciliationRun, last_run, reconcile
from app.worker.jobs import handlers
from app.worker.jobs.audit_checkpoint import write_checkpoint
from app.worker.registry import JobRun
from tests.sync.conftest import FIRST_MARKERS, NO_RECORDS, Json, Sender, SyncWorld, lose_after
from tests.sync.offsite import Copies, settings_of
from tests.sync.test_raise_epoch import raised, recorded, restore

# One night's statements when nothing is wrong, those that begin and end its row included.
NIGHT = 12


# What keeps the bytes and their hash together, so a changed byte needs more than a query.
NO_CHECK = "ALTER TABLE submission DROP CONSTRAINT submission_bytes_match_hash"


def a_night(world: SyncWorld) -> ReconciliationRun:
    """One run, as the worker makes it."""
    with acting_as(SYSTEM):
        return reconcile(world.engine)


def report(sender: Sender, highest: Json | None = None, **counts: int) -> None:
    """A check-in with these counts. ``highest`` is the receipt that the phone calls its newest."""
    newest = highest and {"epoch": highest["ledger_epoch"], "ledger_no": highest["ledger_no"]}
    sender.check_in(counts=NO_RECORDS | counts, highest_receipt=newest)


@pytest.fixture
def world(sync_world: SyncWorld) -> SyncWorld:
    """Three phones with two, three and four households on the server, and with one that waits."""
    for sender, count in zip(sync_world.senders, (2, 3, 4), strict=False):
        newest = sender.answers(*sender.records(count))[-1]["receipt"]
        report(sender, newest, saved=1, received=count - 1, held=1)
    return sync_world


def told(world: SyncWorld) -> list[tuple[Any, ...]]:
    """What the audit trail has of the nights."""
    return world.rows(
        "SELECT action, detail FROM audit_event"
        " WHERE action IN ('reconciliation.difference', 'ledger.chain_break') ORDER BY id"
    )


def nothing_but(**found: object) -> Json:
    return {
        "unmatched_receipts": 0, "wrong_submissions": 0, "files": 0, "checkpoints_ok": True,
    } | found  # fmt: skip


# A whole register


def test_a_whole_register_balances(world: SyncWorld) -> None:
    run = a_night(world)
    assert run.result == "balanced"
    assert run.totals == {
        "submissions": 9, "receipts": 9, "entries": 9, "unmatched_receipts": 0,
        "wrong_submissions": 0, "phone_files": 0, "store_events": 0, "phones_with_losses": 0,
    }  # fmt: skip
    assert world.one(
        "SELECT id, result, ledger_epoch, head_no, totals, device_differences, phone_differences,"
        " store_events, lost_above_floor, chain_ok, submissions_ok, checkpoints_ok,"
        " chain_first_bad, started_at <= finished_at FROM reconciliation_run"
    ) == (run.id, "balanced", 1, 9, run.totals, [], [], [], [], True, True, True, None, True)
    assert told(world) == []


def test_a_register_with_nothing_in_it(sync_world: SyncWorld) -> None:
    assert a_night(sync_world).result == "balanced"


def test_records_that_arrive_meanwhile_are_no_difference(
    world: SyncWorld, monkeypatch: pytest.MonkeyPatch
) -> None:
    sender = world.senders[0]

    def while_a_phone_sends(name: str) -> None:
        looks: Callable[..., Any] = getattr(module, name)

        def look(*given: Any, **named: Any) -> Any:  # noqa: ANN401
            newest = sender.answers(*sender.records(2))[-1]["receipt"]
            report(sender, newest, received=sender.made)
            return looks(*given, **named)

        monkeypatch.setattr(module, name, look)

    for name in ("verify_submissions", "verify_audit_checkpoints", "verify_chain"):
        while_a_phone_sends(name)
    run = a_night(world)
    # Where the next run begins: what came later may not have been looked at.
    assert (run.result, run.head_no) == ("balanced", 9)


# Planted faults, each found in the same night


CHANGED_WITH_ITS_HASH = """
    UPDATE submission SET payload = 'x', payload_hash = encode(sha256('x'), 'hex')
    WHERE ledger_no = 4
"""


def of(world: SyncWorld, ledger_no: int) -> str:
    """The phone that sent this record."""
    (device_id,) = world.one("SELECT device_id FROM submission WHERE ledger_no = :no", no=ledger_no)
    return str(device_id)


def test_a_record_without_its_receipt(world: SyncWorld) -> None:
    """Criterion A9, the first of its three faults. The phone counts one more than it was given."""
    world.without_guards("DELETE FROM receipt_log WHERE ledger_no = 4")
    run = a_night(world)
    device_id = of(world, 4)
    assert run.device_differences == [
        {"ledger_no": 4, "device_id": device_id, "what": "no_receipt"}
    ]
    assert run.phone_differences == [
        {"device_id": device_id, "file_no": 1, "receipted": 3, "issued": 2, "lost": 0}
    ]
    assert told(world) == [
        ("reconciliation.difference", nothing_but(unmatched_receipts=1, files=1))
    ]


@pytest.mark.parametrize(
    ("damage", "what", "found"),
    [
        (
            "UPDATE receipt_log SET payload_hash = repeat('ab', 32) WHERE ledger_no = 4",
            "other_receipt", {"unmatched_receipts": 1},
        ),
        (
            "UPDATE receipt_log SET rev = rev + 1 WHERE ledger_no = 4",
            "other_receipt", {"unmatched_receipts": 1},
        ),
        (
            "UPDATE submission SET payload = payload || ' ' WHERE ledger_no = 4",
            "wrong_submission", {"wrong_submissions": 1},
        ),
        (
            CHANGED_WITH_ITS_HASH,
            "other_receipt", {"unmatched_receipts": 1, "wrong_submissions": 1},
        ),
    ],
)  # fmt: skip
def test_a_record_that_does_not_fit_is_named_with_its_phone(
    world: SyncWorld, damage: str, what: str, found: Json
) -> None:
    world.without_guards(NO_CHECK, damage)
    run = a_night(world)
    assert run.result == "difference"
    assert run.device_differences[0] == {"ledger_no": 4, "device_id": of(world, 4), "what": what}
    assert len(run.device_differences) == sum(found.values())
    assert run.submissions_ok is ("wrong_submissions" not in found)
    assert run.phone_differences == []
    assert told(world) == [("reconciliation.difference", nothing_but(**found))]


def test_a_receipt_of_another_phone(world: SyncWorld) -> None:
    """Both phones are found: the one that has it, and the one whose newest receipt is gone."""
    world.without_guards(
        "UPDATE receipt_log SET device_id = %(other)s WHERE ledger_no = 5",
        other=world.senders[0].phone.device_id,
    )
    run = a_night(world)
    assert run.device_differences == [
        {"ledger_no": 5, "device_id": of(world, 5), "what": "other_receipt"}
    ]
    assert run.phone_differences == [
        {"device_id": of(world, 5), "file_no": 1, "receipted": 3, "issued": 2, "lost": 0,
         "unknown_receipt": 5}
    ]  # fmt: skip


def test_a_receipt_without_its_record(world: SyncWorld) -> None:
    device_id = of(world, 4)
    world.without_guards("DELETE FROM submission WHERE ledger_no = 4")
    run = a_night(world)
    assert run.device_differences == [
        {"ledger_no": 4, "device_id": device_id, "what": "no_submission"},
        # Nobody but the receipt knows any more who sent it.
        {"ledger_no": 4, "what": "wrong_submission"},
    ]
    # The phone has every receipt that it was given.
    assert run.phone_differences == []


def test_a_record_that_is_gone_with_its_receipt(world: SyncWorld) -> None:
    """The ledger alone still knows of it, and the phone that sent it."""
    device_id = of(world, 5)
    world.without_guards(
        "DELETE FROM submission WHERE ledger_no = 5", "DELETE FROM receipt_log WHERE ledger_no = 5"
    )
    run = a_night(world)
    assert (run.totals["submissions"], run.totals["receipts"], run.totals["entries"]) == (8, 8, 9)
    assert run.device_differences == [{"ledger_no": 5, "what": "wrong_submission"}]
    assert run.phone_differences == [
        {"device_id": device_id, "file_no": 1, "receipted": 3, "issued": 2, "lost": 0,
         "unknown_receipt": 5}
    ]  # fmt: skip


def test_a_phone_that_says_it_has_more_receipts_than_were_given(world: SyncWorld) -> None:
    """Criterion A9, the second fault."""
    report(world.senders[1], None, received=1, held=1, secured=1, trimmed=1, stuck=7, saved=9)
    run = a_night(world)
    assert run.result == "difference"
    assert run.phone_differences == [
        {"device_id": str(world.senders[1].phone.device_id), "file_no": 1, "receipted": 4,
         "issued": 3, "lost": 0}
    ]  # fmt: skip
    assert run.device_differences == []
    assert told(world) == [("reconciliation.difference", nothing_but(files=1))]


@pytest.mark.parametrize(
    "newest", [{"ledger_epoch": 1, "ledger_no": 6}, {"ledger_epoch": 2, "ledger_no": 5}]
)
def test_a_phone_whose_newest_receipt_nobody_gave(world: SyncWorld, newest: Json) -> None:
    """Number 6 is of another phone, and there was no epoch 2."""
    report(world.senders[1], newest, received=3)
    (found,) = a_night(world).phone_differences
    assert found == {
        "device_id": str(world.senders[1].phone.device_id), "file_no": 1, "receipted": 3,
        "issued": 3, "lost": 0, "unknown_receipt": newest["ledger_no"],
    }  # fmt: skip


@pytest.mark.parametrize(
    ("damage", "first_bad"),
    [
        ("UPDATE ledger_entry SET at = at + interval '1 second' WHERE ledger_no = 4", 4),
        ("UPDATE ledger_entry SET entry_hash = repeat('ab', 32) WHERE ledger_no = 4", 4),
        ("DELETE FROM ledger_entry WHERE ledger_no = 4", 4),
        ("DELETE FROM ledger_entry WHERE ledger_no = 9", 9),
    ],
)
def test_a_changed_ledger(world: SyncWorld, damage: str, first_bad: int) -> None:
    """Criterion A9, the third fault: whoever can switch the triggers off still leaves a trace."""
    world.without_guards(damage)
    run = a_night(world)
    assert (run.result, run.chain_ok, run.chain_first_bad) == ("difference", False, first_bad)
    assert told(world)[0] == ("ledger.chain_break", {"ledger_no": first_bad})
    # A changed line alone is no loss of a record. A missing one is.
    assert len(told(world)) == (2 if damage.startswith("DELETE") else 1)


def test_a_changed_audit_trail(world: SyncWorld) -> None:
    with transaction(world.engine) as db:
        write_checkpoint(db)
    world.without_guards(
        "UPDATE audit_event SET reason_code = 'synthetic'"
        " WHERE id = (SELECT min(id) FROM audit_event)"
    )
    run = a_night(world)
    assert (run.result, run.checkpoints_ok, run.chain_ok) == ("difference", False, True)
    assert told(world) == [("reconciliation.difference", nothing_but(checkpoints_ok=False))]


def test_many_differences_are_counted_and_the_first_ones_named(
    world: SyncWorld, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(module, "_MOST", 2)
    damage = ("DELETE FROM receipt_log", "UPDATE submission SET payload = 'x'")
    world.without_guards(NO_CHECK, *damage)
    run = a_night(world)
    assert [(one["ledger_no"], one["what"]) for one in run.device_differences] == [
        (1, "no_receipt"), (2, "no_receipt"), (1, "wrong_submission"), (2, "wrong_submission"),
    ]  # fmt: skip
    assert (run.totals["unmatched_receipts"], run.totals["wrong_submissions"]) == (9, 9)
    assert (len(run.phone_differences), run.totals["phone_files"]) == (2, 3)
    assert told(world) == [
        (
            "reconciliation.difference",
            nothing_but(unmatched_receipts=9, wrong_submissions=9, files=3),
        )
    ]


# Night after night


def a_night_passes(world: SyncWorld) -> None:
    """The runs so far are a day old, and what the phones said came an hour before them."""
    world.without_guards(
        "UPDATE reconciliation_run SET (started_at, finished_at) ="
        " (started_at - interval '1 day', finished_at - interval '1 day')",
        "UPDATE device_report SET received_at = received_at - interval '25 hours'",
        "UPDATE phone_event SET received_at = received_at - interval '25 hours'",
    )


def test_a_difference_is_told_every_night_until_it_is_gone(world: SyncWorld) -> None:
    world.without_guards(
        "UPDATE receipt_log SET payload_hash = repeat('ab', 32) WHERE ledger_no = 4"
    )
    for _ in range(3):
        run = a_night(world)
        assert [(one["ledger_no"], one["what"]) for one in run.device_differences] == [
            (4, "other_receipt")
        ]
        a_night_passes(world)
        world.senders[0].answers(*world.senders[0].records(1))
    world.without_guards(
        "UPDATE receipt_log r SET payload_hash = s.payload_hash FROM submission s"
        " WHERE s.ledger_no = r.ledger_no"
    )
    assert a_night(world).result == "balanced"
    assert len(told(world)) == 3


def test_a_phone_is_told_until_it_says_something_else(world: SyncWorld) -> None:
    sender = world.senders[1]
    report(sender, None, received=4)
    for _ in range(3):
        run = a_night(world)
        assert [one["receipted"] for one in run.phone_differences] == [4]
        a_night_passes(world)
    report(sender, None, received=3)
    assert a_night(world).result == "balanced"


def test_each_night_begins_where_the_last_right_one_ended(
    world: SyncWorld, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The owner's rule: nothing is read again where its number is enough."""
    assert a_night(world).result == "balanced"
    a_night_passes(world)
    sender = world.senders[0]
    report(sender, sender.answers(*sender.records(2))[-1]["receipt"], received=4)
    begun: dict[str, tuple[Any, ...]] = {}

    def watch(name: str) -> None:
        looks: Callable[..., Any] = getattr(module, name)

        def look(_db: Any, *given: Any) -> Any:  # noqa: ANN401
            begun[name] = given
            return looks(_db, *given)

        monkeypatch.setattr(module, name, look)

    for name in ("verify_submissions", "verify_audit_checkpoints", "verify_chain"):
        watch(name)
    assert a_night(world).result == "balanced"
    # The chain is always read from its first entry.
    assert begun == {
        "verify_submissions": (10,), "verify_audit_checkpoints": (10,), "verify_chain": (),
    }  # fmt: skip


def test_an_older_record_that_is_gone_is_found_by_the_totals(world: SyncWorld) -> None:
    assert a_night(world).result == "balanced"
    a_night_passes(world)
    world.without_guards("DELETE FROM receipt_log WHERE ledger_no = 2")
    run = a_night(world)
    assert run.device_differences == [
        {"ledger_no": 2, "device_id": of(world, 2), "what": "no_receipt"}
    ]


def test_only_phones_that_reported_since_are_compared(world: SyncWorld) -> None:
    assert a_night(world).result == "balanced"
    a_night_passes(world)
    damage = "UPDATE device_report SET counts = counts || '{\"received\": 99}'"
    world.without_guards(damage)
    assert a_night(world).result == "balanced"
    # One that came in while the last run was reading counts as one that came since.
    world.without_guards(
        "UPDATE device_report SET received_at = ("
        " SELECT max(started_at) - interval '4 minutes' FROM reconciliation_run)"
    )
    assert len(a_night(world).phone_differences) == 3


def test_what_a_phone_reports_once_is_told_once(world: SyncWorld) -> None:
    first, second = world.senders[:2]
    lost = [str(uuid.uuid4()) for _ in range(3)]

    def event_of(kind: str, **detail: object) -> Json:
        return {"event_id": str(uuid.uuid4()), "kind": kind, "detail": detail}

    first.check_in(
        events=[
            event_of("store_event", reason="key_absent", file_no=1),
            event_of("store_event", reason="key_absent", file_no=2),
            event_of("store_event", reason="file_unreadable", file_no=3),
            event_of("failed_receipts", count=4),
            event_of("trimmed_above_floor", record_ids=lost[:2]),
        ]
    )
    second.check_in(
        events=[
            event_of("failed_receipts", count=2),
            event_of("failed_receipts", count=1),
            event_of("trimmed_above_floor", record_ids=lost[1:]),
            event_of("trimmed_above_floor", record_ids=lost[1:]),
        ]
    )
    one, other = (str(sender.phone.device_id) for sender in (first, second))
    run = a_night(world)
    # A phone that lost a file has not made the server wrong.
    assert run.result == "balanced"
    assert sorted(run.store_events, key=str) == sorted(
        [
            {"device_id": one, "kind": "store_event", "reason": "key_absent", "how_many": 2},
            {"device_id": one, "kind": "store_event", "reason": "file_unreadable", "how_many": 1},
            {"device_id": one, "kind": "failed_receipts", "how_many": 4},
            {"device_id": other, "kind": "failed_receipts", "how_many": 3},
        ],
        key=str,
    )
    assert sorted(run.lost_above_floor, key=str) == sorted(
        [
            {"device_id": one, "record_ids": sorted(lost[:2])},
            {"device_id": other, "record_ids": sorted(lost[1:])},
        ],
        key=str,
    )
    a_night_passes(world)
    second.check_in(events=[event_of("failed_receipts", count=9)])
    run = a_night(world)
    assert run.store_events == [{"device_id": other, "kind": "failed_receipts", "how_many": 9}]
    assert run.lost_above_floor == []


def test_a_night_that_broke_off_is_no_night(
    world: SyncWorld, monkeypatch: pytest.MonkeyPatch
) -> None:
    world.senders[0].check_in(
        events=[{"event_id": str(uuid.uuid4()), "kind": "failed_receipts", "detail": {"count": 1}}]
    )

    def break_off(*_given: object) -> None:
        raise ConnectionResetError

    with monkeypatch.context() as broken:
        broken.setattr(module, "verify_chain", break_off)
        with pytest.raises(ConnectionResetError):
            a_night(world)
    assert world.one(
        "SELECT result, submissions_ok, chain_ok, chain_first_bad FROM reconciliation_run"
    ) == ("failed", True, None, None)
    assert told(world) == []
    assert "reconciliation_failed" in world.log.text
    a_night_passes(world)
    run = a_night(world)
    assert (run.result, len(run.store_events)) == ("balanced", 1)


def test_a_night_costs_the_same_few_statements(world: SyncWorld) -> None:
    statements: list[str] = []

    @event.listens_for(world.engine, "before_cursor_execute")
    def count(_connection: Any, _cursor: Any, statement: str, *_rest: Any) -> None:  # noqa: ANN401
        statements.append(statement)

    def of_one_night() -> int:
        statements.clear()
        assert a_night(world).result == "balanced"
        cost = len(statements)
        a_night_passes(world)
        return cost

    first = of_one_night()
    for number in range(10):
        sender = world.sender(100 + number)
        report(sender, sender.answers(*sender.records(6))[-1]["receipt"], received=6)
    assert (first, of_one_night()) == (NIGHT, NIGHT)


# After a restore


def test_what_a_restore_took_is_no_difference(sync_world: SyncWorld) -> None:
    """Three phones: one has not heard of it, one has sent again, one has let go of a household."""
    copies = Copies(sync_world.engine, settings_of(sync_world.database))
    unaware, again, let_go = sync_world.senders[:3]
    lost: dict[str, list[Any]] = {}
    for sender in (unaware, again, let_go):
        sender.answers(*sender.records(2))
    run = copies.make()
    newest: dict[str, Json] = {}
    for name, sender in (("unaware", unaware), ("again", again), ("let_go", let_go)):
        lost[name] = sender.records(2)
        newest[name] = sender.answers(*lost[name])[-1]["receipt"]
    restore(sync_world, run)
    raised(copies, recorded(copies, run))

    report(unaware, newest["unaware"], received=4)
    sent = again.answers(*lost["again"])[-1]["receipt"]
    heard = FIRST_MARKERS | {"ledger_epoch": 2}
    again.check_in(
        markers=heard, counts=NO_RECORDS | {"received": 4},
        highest_receipt={"epoch": 2, "ledger_no": sent["ledger_no"]},
    )  # fmt: skip
    gone = [str(record.record_id) for record in lost["let_go"]]
    let_go.check_in(
        markers=heard, counts=NO_RECORDS | {"received": 2, "trimmed": 2},
        highest_receipt={"epoch": 1, "ledger_no": newest["let_go"]["ledger_no"]},
        events=[{"event_id": str(uuid.uuid4()), "kind": "trimmed_above_floor",
                 "detail": {"record_ids": gone}}],
    )  # fmt: skip
    run_after = a_night(sync_world)
    assert (run_after.result, run_after.ledger_epoch) == ("balanced", 2)
    assert run_after.lost_above_floor == [
        {"device_id": str(let_go.phone.device_id), "record_ids": sorted(gone)}
    ]

    # The same words of phones that have heard of it, and of one household more than was lost. That
    # it was told of the two once more, after another restore, makes them no more than two.
    unaware.check_in(markers=heard, counts=NO_RECORDS | {"received": 4}, highest_receipt=None)
    let_go.check_in(
        markers=heard, counts=NO_RECORDS | {"received": 2, "trimmed": 3}, highest_receipt=None,
        events=[{"event_id": str(uuid.uuid4()), "kind": "trimmed_above_floor",
                 "detail": {"record_ids": gone}}],
    )  # fmt: skip
    found = a_night(sync_world).phone_differences
    assert sorted((one["receipted"], one["issued"], one["lost"]) for one in found) == [
        (4, 2, 0), (5, 2, 2),
    ]  # fmt: skip


def test_what_a_restore_left_has_to_be_there(sync_world: SyncWorld) -> None:
    """Only a receipt above the floor may be unknown. Entries up to the floor survived."""
    copies = Copies(sync_world.engine, settings_of(sync_world.database))
    first, second = sync_world.senders[:2]
    of_another = first.answers(*first.records(2))[-1]["receipt"]
    second.answers(*second.records(2))
    run = copies.make()
    lost = second.answers(*second.records(1))[-1]["receipt"]
    restore(sync_world, run)
    raised(copies, recorded(copies, run))
    report(second, lost, received=2)
    assert a_night(sync_world).result == "balanced"
    report(second, of_another, received=2)
    (found,) = a_night(sync_world).phone_differences
    assert found["unknown_receipt"] == of_another["ledger_no"] == 2


def test_a_receipt_that_was_signed_again_is_counted_once(sync_world: SyncWorld) -> None:
    """A copy that ended at entry 2 was restored, and then one that has the third as well."""
    phone = sync_world.senders[0]
    records = phone.records(3)
    phone.answers(*records)
    sync_world.raise_epoch(floor=2)
    sync_world.raise_epoch(floor=2)
    third = phone.answers(records[2])[0]["receipt"]
    assert (third["ledger_epoch"], third["ledger_no"]) == (3, 3)

    report(phone, third, received=3)
    run = a_night(sync_world)
    assert run.result == "balanced"
    assert [run.totals[name] for name in ("submissions", "receipts", "entries")] == [3, 3, 3]
    # There was no epoch 4, and for the second entry the receipt from before is good.
    for never in ({"ledger_epoch": 4}, {"ledger_no": 2}):
        report(phone, third | never, received=3)
        (found,) = a_night(sync_world).phone_differences
        assert found["unknown_receipt"] == (third | never)["ledger_no"]
    # A restore since, of a copy from after the third receipt, leaves it as it is.
    sync_world.raise_epoch(floor=3)
    report(phone, third, received=3)
    assert a_night(sync_world).result == "balanced"


def test_a_receipt_that_nobody_signed_again_is_told(sync_world: SyncWorld) -> None:
    """Both restores left the entry where it was, so its phone has the receipt of epoch 1."""
    phone = sync_world.senders[0]
    third = phone.answers(*phone.records(3))[2]["receipt"]
    sync_world.raise_epoch(floor=3)
    sync_world.raise_epoch(floor=3)
    report(phone, third | {"ledger_epoch": 3}, received=3)
    (found,) = a_night(sync_world).phone_differences
    assert found["unknown_receipt"] == 3


def test_what_a_later_copy_brought_back_is_not_lost(sync_world: SyncWorld) -> None:
    """The phone had let go of two households above the floor of the first of two restores. The
    second one has brought back the older of them."""
    phone = sync_world.senders[0]
    records = phone.records(3)
    third = phone.answers(*records)[2]["receipt"]
    sync_world.raise_epoch(floor=2)
    sync_world.raise_epoch(floor=2)
    gone, brought_back = str(uuid.uuid4()), str(records[2].record_id)
    phone.check_in(
        events=[{"event_id": str(uuid.uuid4()), "kind": "trimmed_above_floor",
                 "detail": {"record_ids": [brought_back, gone]}}],
    )  # fmt: skip

    def says(**counts: int) -> None:
        phone.check_in(
            markers=FIRST_MARKERS | {"ledger_epoch": 3}, counts=NO_RECORDS | counts,
            highest_receipt={"epoch": 1, "ledger_no": third["ledger_no"]},
        )  # fmt: skip

    says(received=2, trimmed=2)
    run = a_night(sync_world)
    assert run.lost_above_floor == [{"device_id": str(phone.phone.device_id), "record_ids": [gone]}]
    assert run.result == "balanced"
    # Counted twice, it would hide that the phone has one receipt more than the server gave.
    says(received=3, trimmed=2)
    (found,) = a_night(sync_world).phone_differences
    assert (found["receipted"], found["issued"], found["lost"]) == (5, 3, 1)


def test_what_a_phone_named_and_the_server_loses_later(sync_world: SyncWorld) -> None:
    """After a restore a phone names all that it has let go of, and the server has it. Weeks later
    one of these is gone. No run has named it, and no phone has its bytes any more."""
    phone = sync_world.senders[0]
    records = phone.records(3)
    phone.answers(*records)
    sync_world.raise_epoch(floor=0)
    heard = FIRST_MARKERS | {"ledger_epoch": 2}
    trimmed = NO_RECORDS | {"trimmed": 3}
    phone.check_in(
        markers=heard, counts=trimmed,
        events=[{"event_id": str(uuid.uuid4()), "kind": "trimmed_above_floor",
                 "detail": {"record_ids": [str(record.record_id) for record in records]}}],
    )  # fmt: skip
    run = a_night(sync_world)
    assert (run.result, run.lost_above_floor) == ("balanced", [])
    a_night_passes(sync_world)

    lose_after(sync_world.database, 2)
    phone.check_in(markers=heard, counts=trimmed)
    for _night in range(2):
        run = a_night(sync_world)
        (found,) = run.phone_differences
        assert (found["receipted"], found["issued"], found["lost"]) == (3, 2, 0)
        assert run.result == "difference"
        a_night_passes(sync_world)

    # A raise ends it: the phone names all of them once more, and this run says which one is gone.
    sync_world.raise_epoch(floor=0)
    phone.check_in(
        markers=heard | {"ledger_epoch": 3}, counts=trimmed,
        events=[{"event_id": str(uuid.uuid4()), "kind": "trimmed_above_floor",
                 "detail": {"record_ids": [str(record.record_id) for record in records]}}],
    )  # fmt: skip
    of_phone = str(phone.phone.device_id)
    run = a_night(sync_world)
    assert run.lost_above_floor == [
        {"device_id": of_phone, "record_ids": [str(records[2].record_id)]}
    ]
    assert run.result == "balanced"
    # And it is known from then on, however long ago the phone said it.
    a_night_passes(sync_world)
    phone.check_in(markers=heard | {"ledger_epoch": 3}, counts=trimmed)
    assert a_night(sync_world).result == "balanced"


def names(phone: Sender, record_ids: list[str], **report: object) -> None:
    """As after a restore: these it has let go of, and can no longer send."""
    events = [{"event_id": str(uuid.uuid4()), "kind": "trimmed_above_floor",
               "detail": {"record_ids": record_ids}}]  # fmt: skip
    phone.check_in(events=events, **report)


def test_what_every_phone_lost_is_named_the_same_night(
    sync_world: SyncWorld, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Of other things the first ones are enough. A loss that no run has named would be a difference
    in all later nights."""
    monkeypatch.setattr(module, "_MOST", 1)
    gone = [str(uuid.uuid4()) for _ in range(3)]
    for phone, record_id in zip(sync_world.senders, gone, strict=False):
        names(phone, [record_id], counts=NO_RECORDS | {"trimmed": 1})
    run = a_night(sync_world)
    assert sorted(one["record_ids"][0] for one in run.lost_above_floor) == sorted(gone)
    assert (run.totals["phones_with_losses"], run.result) == (3, "balanced")
    a_night_passes(sync_world)
    for phone in sync_world.senders[:3]:
        phone.check_in(counts=NO_RECORDS | {"trimmed": 1})
    assert a_night(sync_world).result == "balanced"


def test_one_phone_fills_no_row(sync_world: SyncWorld, monkeypatch: pytest.MonkeyPatch) -> None:
    """Whoever makes up households cannot make the run fail."""
    monkeypatch.setattr(module, "_MOST_OF_ONE_PHONE", 2)
    made_up = [str(uuid.uuid4()) for _ in range(5)]
    names(sync_world.senders[0], made_up)
    names(sync_world.senders[0], made_up[:3])
    (found,) = a_night(sync_world).lost_above_floor
    assert found["record_ids"] == sorted(made_up)[:2]


def test_a_run_that_was_dated_ahead_hides_nothing(sync_world: SyncWorld) -> None:
    """The clock of the database was ten days ahead for one night."""
    phone = sync_world.senders[0]
    phone.answers(*phone.records(1))
    assert a_night(sync_world).result == "balanced"
    sync_world.without_guards(
        "UPDATE reconciliation_run SET (started_at, finished_at) ="
        " (started_at + interval '10 days', finished_at + interval '10 days')"
    )
    names(phone, [str(uuid.uuid4())], highest_receipt={"epoch": 1, "ledger_no": 9})
    run = a_night(sync_world)
    assert (run.totals["phone_files"], run.totals["phones_with_losses"]) == (1, 1)


# The job and the command


def test_the_job_leaves_a_row_and_the_command_shows_it(world: SyncWorld) -> None:
    def shown() -> dict[str, Any] | None:
        with transaction(world.engine) as db:
            return last_run(db)

    assert shown() is None
    config = ConfigTable(world.engine)
    job = JobRun(1, "sync.reconcile", {}, 1, world.engine, config)
    run = handlers(settings_of(world.database))["sync.reconcile"]
    with acting_as(SYSTEM):
        run(job)
        # A difference is a result. The job has not failed, and is not tried again.
        world.without_guards("DELETE FROM receipt_log WHERE ledger_no = 4")
        run(job)
    newest = shown()
    assert newest is not None
    assert (newest["result"], newest["totals"]["receipts"]) == ("difference", 8)
    assert world.rows("SELECT result FROM reconciliation_run ORDER BY finished_at") == [
        ("balanced",), ("difference",),
    ]  # fmt: skip
