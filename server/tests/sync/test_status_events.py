"""What became of a household after it came, as its phone is told it (S17, activity 6)."""

import uuid
from collections.abc import Callable, Sequence
from itertools import cycle

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.actor import Actor
from app.core.db import transaction
from app.modules.ledger import EVENT_TYPES, EventType, append, service
from app.modules.sync import status_events
from app.modules.sync.release import RELEASED
from app.modules.sync.status_events import LaterStatus, Position, statuses_after
from tests.sync.conftest import FIRST_MARKERS, Json, Sender, SyncWorld

SYSTEM = Actor("system")
SOME_HASH = "ab" * 32
# Events as S37, S38 and S39 will register them.
LATER: dict[str, LaterStatus] = {
    "household.withdrawn": "withdrawn",
    "household.erased": "erased",
    "household.corrected": "corrected",
    "household.restored": "cleared",
}
type Happen = Callable[[Sequence[tuple[str, str]]], list[int]]


def why(_db: Session, ledger_nos: Sequence[int]) -> dict[int, str]:
    return {ledger_no: f"reason_of_{ledger_no}" for ledger_no in ledger_nos}


@pytest.fixture
def happen(sync_world: SyncWorld, monkeypatch: pytest.MonkeyPatch) -> Happen:
    """Lets an event of a later stage happen to a household. Gives the numbers of the entries."""
    types = {**EVENT_TYPES, **{name: EventType(name, has_subject=True) for name in LATER}}
    monkeypatch.setattr(service, "EVENT_TYPES", types)
    monkeypatch.setattr(status_events, "EVENT_TYPES", types)
    monkeypatch.setattr(status_events, "_TOLD", dict(status_events._TOLD))
    for name, status in LATER.items():
        status_events.register(name, status, why)

    def let_happen(events: Sequence[tuple[str, str]]) -> list[int]:
        with transaction(sync_world.engine) as db:
            return [
                append(
                    db, event_type, subject_id=uuid.UUID(record_id), content_hash=SOME_HASH,
                    actor=SYSTEM,
                ).ledger_no
                for record_id, event_type in events
            ]  # fmt: skip

    return let_happen


def stored(sender: Sender, count: int) -> list[str]:
    """The IDs of new households of this phone."""
    ids = []
    for first in range(0, count, 20):
        batch = sender.records(min(20, count - first))
        ids += [answer["record_id"] for answer in sender.answers(*batch)]
    return ids


def ask(sender: Sender, marker: Json | None = None) -> Json:
    markers = FIRST_MARKERS if marker is None else FIRST_MARKERS | {"status": marker}
    return sender.check_in(markers=markers)


def told(answer: Json) -> list[tuple[str, str, int]]:
    return [(one["record_id"], one["status"], one["ledger_no"]) for one in answer["statuses"]]


def test_450_statuses_come_in_three_answers(sync_world: SyncWorld, happen: Happen) -> None:
    """Each once, with its reason, and never one of another member (A8)."""
    ours, theirs = sync_world.senders[:2]
    households, foreign = stored(ours, 450), stored(theirs, 40)
    mixed = [*households]
    for place, record_id in enumerate(foreign):
        mixed.insert(place * 12, record_id)
    numbers = happen(list(zip(mixed, cycle(LATER), strict=False)))
    expected = [
        {
            "record_id": record_id,
            "status": LATER[event_type],
            "reason_code": f"reason_of_{ledger_no}",
            "ledger_no": ledger_no,
        }
        for record_id, event_type, ledger_no in zip(mixed, cycle(LATER), numbers, strict=False)
        if record_id not in foreign
    ]
    answers, marker = [], None
    for _ in range(4):
        answers.append(ask(ours, marker))
        marker = answers[-1]["status_marker"]
    assert [len(answer["statuses"]) for answer in answers] == [200, 200, 50, 0]
    assert [answer["statuses_more"] for answer in answers] == [True, True, False, False]
    assert [one for answer in answers for one in answer["statuses"]] == expected
    assert {one["status"] for one in expected} == set(LATER.values())


def test_only_the_newest_status_of_a_household_is_told(
    sync_world: SyncWorld, happen: Happen
) -> None:
    """A withdrawal that was taken back is told as that, also to a phone that knew of neither."""
    phone = sync_world.senders[0]
    first, second = stored(phone, 2)
    withdrawn, corrected, cleared = happen(
        [
            (first, "household.withdrawn"),
            (second, "household.corrected"),
            (first, "household.restored"),
        ]
    )
    everything = [(second, "corrected", corrected), (first, "cleared", cleared)]
    assert told(ask(phone)) == everything
    between = {"epoch": 1, "ledger_no": withdrawn}
    assert told(ask(phone, between)) == everything
    assert told(ask(phone, {"epoch": 1, "ledger_no": corrected})) == everything[1:]


def test_a_status_that_a_restore_lost_is_told_again(sync_world: SyncWorld, happen: Happen) -> None:
    """Under its new number, which the phone's old marker had already passed (PA-25)."""
    phone = sync_world.senders[0]
    first, second, third = stored(phone, 3)
    happen([(first, "household.withdrawn"), (second, "household.erased")])
    marker = ask(phone)["status_marker"]
    assert marker == {"epoch": 1, "ledger_no": 5}

    sync_world.lose_after(4)
    sync_world.raise_epoch(floor=4)
    (again,) = happen([(second, "household.erased")])
    assert again == 5
    answer = ask(phone, marker)
    assert told(answer) == [(second, "erased", 5)]
    assert answer["status_marker"] == {"epoch": 2, "ledger_no": 5}
    assert told(ask(phone, answer["status_marker"])) == []

    # A second restore went back less far. For who slept through both the lower floor counts.
    happen([(third, "household.corrected"), (first, "household.restored")])
    sync_world.lose_after(6)
    sync_world.raise_epoch(floor=6)
    (last,) = happen([(first, "household.restored")])
    everything = [(second, "erased", 5), (third, "corrected", 6), (first, "cleared", last)]
    assert told(ask(phone, marker)) == everything
    assert told(ask(phone, {"epoch": 2, "ledger_no": 7})) == everything[2:]
    # One that knew less than the floor begins where it was.
    assert told(ask(phone, {"epoch": 1, "ledger_no": 3})) == everything


def test_a_page_after_a_restore_goes_on_in_the_new_epoch(
    sync_world: SyncWorld, happen: Happen
) -> None:
    phone = sync_world.senders[0]
    households = stored(phone, 4)
    sync_world.raise_epoch(floor=4)
    happen([(record_id, "household.withdrawn") for record_id in households])
    sync_world.set("checkin.status_page", 3)
    answer = ask(phone, {"epoch": 1, "ledger_no": 900})
    assert (len(answer["statuses"]), answer["statuses_more"]) == (3, True)
    assert answer["status_marker"] == {"epoch": 2, "ledger_no": 7}
    answer = ask(phone, answer["status_marker"])
    assert told(answer) == [(households[3], "withdrawn", 8)]


def test_the_marker_is_never_above_what_the_server_has(
    sync_world: SyncWorld, happen: Happen
) -> None:
    """Whatever the phone said: the server lost its last entries, and nobody has told it yet. What
    is written under those numbers from now on is new to the phone.
    """
    phone = sync_world.senders[0]
    first, second = stored(phone, 2)
    happen([(first, "household.withdrawn"), (second, "household.withdrawn")])
    ahead = ask(phone)["status_marker"]
    sync_world.lose_after(3)
    answer = ask(phone, ahead)
    assert (told(answer), answer["status_marker"]) == ([], {"epoch": 1, "ledger_no": 3})
    happen([(second, "household.erased")])
    assert told(ask(phone, answer["status_marker"])) == [(second, "erased", 4)]


def test_every_event_of_a_household_has_its_status() -> None:
    """A stage that adds one names what the phone shows, or a phone would never hear of it."""
    assert {name for name in EVENT_TYPES if name.startswith("household.")} == set(
        status_events._TOLD
    )


def test_a_status_is_registered_once_and_for_a_household() -> None:
    for event_type in ("household.unheard_of", "submission.received", RELEASED):
        with pytest.raises(ValueError, match="household"):
            status_events.register(event_type, "released", why)


def test_what_came_is_not_read_to_find_what_changed(sync_world: SyncWorld) -> None:
    """The ledger grows with every household. The statement goes by the index of the few others."""
    sender = sync_world.senders[0]
    with transaction(sync_world.engine) as db:
        db.execute(text("SET LOCAL enable_seqscan = off"))
        # The index is right however the first plan was chosen.
        db.execute(text("SET LOCAL plan_cache_mode = force_generic_plan"))
        query = status_events._NEWEST.text.replace(":member_id", "'{}'").format(
            sender.phone.member_id
        )
        given = {
            ":event_types": "ARRAY['household.released']", ":known_no": "5", ":known_epoch": "1",
            ":last_no": "900", ":most": "201",
        }  # fmt: skip
        for name, value in given.items():
            query = query.replace(name, value)
        plan = "\n".join(line for (line,) in db.execute(text(f"EXPLAIN {query}")))
    assert "ledger_entry_household_event_idx" in plan, plan


def test_the_list_ends_at_the_head_that_was_read(sync_world: SyncWorld, happen: Happen) -> None:
    """An entry that comes while the answer is put together is told the next time, not lost."""
    phone = sync_world.senders[0]
    first, second = stored(phone, 2)
    happen([(first, "household.withdrawn"), (second, "household.withdrawn")])
    with transaction(sync_world.engine) as db:
        member = phone.phone.member_id
        page = statuses_after(db, member, Position(1, 0), head=Position(1, 3), most=200)
    assert [one.ledger_no for one in page.statuses] == [3]
    assert (page.upto, page.more) == (Position(1, 3), False)
