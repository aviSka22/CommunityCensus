"""A record names its places by their IDs, and the server takes it whatever it knows of them."""

import uuid
from dataclasses import replace

from app.core.place_files import Area
from tests.areas.conftest import Places
from tests.areas.samples import OTHER_VILLAGE, PLACES, VILLAGE, place, with_changes
from tests.sync.conftest import SyncWorld

LEVELS = ("state", "district", "taluk", "hobli")


def four_ids(area: Area) -> dict[str, uuid.UUID | None]:
    """As step 2 of the form writes them."""
    return {
        "district_id": area.district_id,
        "taluk_id": area.taluk_id,
        "hobli_id": area.hobli_id,
        "village_id": area.id,
    }


def test_a_record_keeps_the_places_that_it_names_known_or_not(sync_world: SyncWorld) -> None:
    """A phone can have a list that this server does not have yet, or no longer offers."""
    places = Places(sync_world.engine)
    places.load(PLACES)
    places.load(with_changes(PLACES, replace(OTHER_VILLAGE, retired=True)))
    elsewhere = [place(level, f"{level} of another list") for level in LEVELS]
    unknown = place("village", "village of another list", *elsewhere)
    named = [four_ids(area) for area in (VILLAGE, OTHER_VILLAGE, unknown)]

    sender = sync_world.senders[0]
    records = [
        sender.record(number, place={level: str(area_id) for level, area_id in ids.items()})
        for number, ids in enumerate(named)
    ]
    answers = sender.answers(*records)

    assert [answer["answer"] for answer in answers] == ["received"] * 3
    assert all(map(sync_world.signs_for, answers, records))
    stored = sync_world.rows(
        "SELECT status, district_id, taluk_id, hobli_id, village_id FROM household"
        " ORDER BY ledger_no"
    )
    assert stored == [("active", *ids.values()) for ids in named]
