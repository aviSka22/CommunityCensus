"""What the rest of the server asks about places."""

import uuid
from dataclasses import astuple, replace

import pytest
from sqlalchemy import Engine

from app.core import areas
from app.core.areas.models import Names
from app.core.db import transaction
from app.core.place_files import Area
from tests.areas.conftest import Places
from tests.areas.samples import (
    ALIAS,
    DISTRICT,
    HOBLI,
    LIST_ID,
    OTHER_DISTRICT,
    OTHER_VILLAGE,
    PLACES,
    STATE,
    TALUK,
    VILLAGE,
    WARD,
    with_changes,
)

NOWHERE = uuid.UUID(int=1)


@pytest.fixture(autouse=True)
def loaded(places: Places) -> None:
    places.load(PLACES)


def ids(found: list[areas.Area]) -> list[uuid.UUID]:
    return [area.id for area in found]


def test_a_place_is_given_as_the_list_has_it(engine: Engine) -> None:
    with transaction(engine) as db:
        assert areas.get(db, NOWHERE) is None
        for area in PLACES.areas:
            found = areas.get(db, area.id)
            assert found is not None
            assert astuple(found) == (
                area.id, area.level, area.parent_id, area.district_id, area.taluk_id,
                area.hobli_id, area.name_kn, area.name_en, "active", 1,
            )  # fmt: skip


def test_a_place_lies_in_all_that_stands_above_it(engine: Engine) -> None:
    with transaction(engine) as db:
        above = [STATE.id, DISTRICT.id, TALUK.id, HOBLI.id]
        assert ids(areas.ancestors(db, VILLAGE.id)) == above
        assert ids(areas.ancestors(db, WARD.id)) == above
        assert ids(areas.ancestors(db, TALUK.id)) == above[:2]
        assert areas.ancestors(db, STATE.id) == []
        assert areas.ancestors(db, NOWHERE) == []
        inside = {
            (area.id, other.id)
            for area in PLACES.areas
            for other in PLACES.areas
            if areas.is_within(db, area.id, other.id)
        }
        assert inside == {
            (area.id, above_or_itself)
            for area in PLACES.areas
            for above_or_itself in {*ids(areas.ancestors(db, area.id)), area.id}
        }
        assert (VILLAGE.id, OTHER_DISTRICT.id) not in inside
        assert (OTHER_VILLAGE.id, OTHER_DISTRICT.id) in inside
        # Nobody is let into a place by its name alone.
        assert not areas.is_within(db, NOWHERE, NOWHERE)
        assert not areas.is_within(db, VILLAGE.id, NOWHERE)


def test_a_retired_place_is_known_and_not_offered(engine: Engine, places: Places) -> None:
    def named(area: Area, name: str) -> Area:
        return replace(area, name_en=name)

    # In the order of their names, whichever came first.
    places.load(with_changes(PLACES, named(VILLAGE, "Sample b"), named(WARD, "Sample a")))
    with transaction(engine) as db:
        assert ids(areas.children(db, HOBLI.id)) == [WARD.id, VILLAGE.id]
        assert ids(areas.children(db, STATE.id)) == [DISTRICT.id, OTHER_DISTRICT.id]
        assert areas.children(db, VILLAGE.id) == []
    places.load(with_changes(PLACES, replace(VILLAGE, retired=True)))
    with transaction(engine) as db:
        assert ids(areas.children(db, HOBLI.id)) == [WARD.id]
        found = areas.get(db, VILLAGE.id)
        assert found is not None
        assert found.status == "retired"
        assert areas.names(db, [VILLAGE.id]) == {
            VILLAGE.id: Names(VILLAGE.name_kn, VILLAGE.name_en)
        }


def test_the_names_of_many_places(engine: Engine) -> None:
    with transaction(engine) as db:
        assert areas.names(db, [STATE.id, WARD.id, NOWHERE]) == {
            STATE.id: Names(STATE.name_kn, STATE.name_en),
            WARD.id: Names(WARD.name_kn, WARD.name_en),
        }
        assert areas.names(db, []) == {}


def test_the_version_is_the_last_one_in_which_a_row_changed(engine: Engine, places: Places) -> None:
    def version() -> areas.ListVersion:
        with transaction(engine) as db:
            return areas.list_version(db)

    assert version() == areas.ListVersion(LIST_ID, 1)
    changed = with_changes(PLACES, VILLAGE)
    places.load(changed)
    assert version() == areas.ListVersion(LIST_ID, 2)
    # Another name of a place is a change too.
    places.load(replace(changed, aliases=(replace(ALIAS, changed_in=3),)))
    assert version() == areas.ListVersion(LIST_ID, 3)
