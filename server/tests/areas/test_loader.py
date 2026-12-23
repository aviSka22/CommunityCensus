"""A list of places is loaded into the tables, and phones hear of all that it changed."""

import csv
import json
import threading
import uuid
from collections import Counter
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, replace

import pytest
from tools.synthetic.place_list import with_place_list

from app.core.actor import acting_as
from app.core.areas import loader
from app.core.areas.loader import Loaded
from app.core.db import transaction
from app.core.place_files import (
    BASE,
    IN_THIS_REPOSITORY,
    Alias,
    Area,
    PlaceList,
    RefusedPlacesError,
    in_folder,
    read_places,
)
from app.core.text import comparison_key
from tests.areas.conftest import OPERATOR, Places
from tests.areas.samples import (
    ALIAS,
    DISTRICT,
    HOBLI,
    LIST_ID,
    OTHER_DISTRICT,
    OTHER_HOBLI,
    OTHER_VILLAGE,
    PLACES,
    STATE,
    TALUK,
    VILLAGE,
    WARD,
    place,
    with_changes,
)

NOTHING = {"added": 0, "changed": 0, "retired": 0, "aliases_added": 0, "aliases_retired": 0}
BOUNDARY_LIST = IN_THIS_REPOSITORY.parents[1] / "boundaries/karnataka_taluks_list.csv"

type Change = Callable[[PlaceList], PlaceList]


def wrote(listed: PlaceList, **numbers: int) -> Loaded:
    return Loaded(listed.id, listed.version, **{**NOTHING, **numbers})


def entries(places: Places) -> list[dict[str, object]]:
    found = places.rows(
        "SELECT actor_label, detail FROM audit_event WHERE action = 'places.list_loaded'"
        " ORDER BY id"
    )
    assert {row.actor_label for row in found} <= {OPERATOR.label}
    return [row.detail for row in found]


def everything(places: Places) -> list[object]:
    """Each row, and the transaction that wrote it: a row that is written again has another."""
    tables = ("area", "area_alias", "config")
    return [tuple(places.rows(f"SELECT xmin::text, * FROM {table} ORDER BY 2")) for table in tables]


def without(listed: PlaceList, *gone: Area) -> PlaceList:
    return replace_areas(listed, [area for area in listed.areas if area not in gone])


def replace_areas(listed: PlaceList, areas: list[Area]) -> PlaceList:
    return PlaceList(listed.id, tuple(areas), listed.aliases)


def rows_of(name: str) -> list[dict[str, str]]:
    path = BOUNDARY_LIST if name == "boundaries" else IN_THIS_REPOSITORY / name
    with path.open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


@pytest.fixture(scope="module")
def base() -> PlaceList:
    return read_places(in_folder(IN_THIS_REPOSITORY))


@pytest.fixture(scope="module")
def synthetic() -> PlaceList:
    return read_places(with_place_list(in_folder(IN_THIS_REPOSITORY)), "synthetic-1")


def test_a_new_server_has_the_state_31_districts_and_240_taluks(
    places: Places, base: PlaceList
) -> None:
    """On live too, and held to the files themselves rather than to what was read of them."""
    assert places.load_base(base, live=True) == wrote(base, added=272, aliases_added=219)
    kannada = {("state", "", ""): "ಕರ್ನಾಟಕ"}
    kannada |= {
        ("district", row["district_name"], ""): row["district_name_kn"]
        for row in rows_of("district-names.csv")
    }
    kannada |= {
        ("taluk", row["district_name"], row["taluk_name"]): row["taluk_name_kn"]
        for row in rows_of("taluk-names.csv")
    }
    pairs = {(row["district_name"], row["taluk_name"]) for row in rows_of("boundaries")}
    assert {(district, taluk) for level, district, taluk in kannada if level == "taluk"} == pairs

    def said(level: str, district: str, taluk: str) -> tuple[str, str, str | None]:
        """Its own name, that of what it lies in, and that of its district."""
        if level == "state":
            return "Karnataka", "", None
        return (district, "Karnataka", None) if level == "district" else (taluk, district, district)

    expected = {}
    for row in rows_of("area-ids.csv"):
        key = (row["level"], row["district_name"], row["taluk_name"])
        name, parent, district = said(*key)
        expected[row["area_id"]] = (key[0], kannada[key], name, parent, district)
    found = places.rows("""
        SELECT area.id::text, area.level, area.name_kn, area.name_en,
            coalesce(parent.name_en, '') AS parent, district.name_en AS district
        FROM area LEFT JOIN area AS parent ON parent.id = area.parent_id
            LEFT JOIN area AS district ON district.id = area.district_id
    """)
    assert {row[0]: tuple(row[1:]) for row in found} == expected
    assert Counter(row.level for row in found) == {"state": 1, "district": 31, "taluk": 240}
    assert places.rows("""
        SELECT DISTINCT kn_review, status, retired_at, synthetic, list_id, changed_in FROM area
    """) == [("awaiting", "active", None, False, "base", 1)]
    assert places.rows("SELECT count(*), min(status) FROM area_alias") == [(219, "active")]


def test_the_first_places_come_once(places: Places, base: PlaceList) -> None:
    places.load_base(base)
    before = everything(places)
    renamed = with_changes(base, replace(base.areas[1], name_en="Sample"))
    assert places.load_base(renamed) is None
    assert everything(places) == before
    assert len(entries(places)) == 1


def test_a_village_added_one_renamed_and_one_retired_are_three_rows(
    places: Places, base: PlaceList, synthetic: PlaceList
) -> None:
    """With 30,000 places, and each load twice."""
    places.load_base(base)
    # The 22 are the places of the first test builds, which every made-up list brings.
    assert places.load(synthetic) == wrote(synthetic, added=30_022)
    villages = (it for it in synthetic.areas if it.level == "village" and not it.retired)
    first, second, third = (next(villages) for _ in range(3))
    new = replace(first, id=uuid.uuid4(), name_kn="ಮಾದರಿ ಹೊಸ", name_en="Sample New")
    renamed = replace(second, name_kn="ಮಾದರಿ ಬೇರೆ", name_en="Sample K.R. Other")
    gone = replace(third, retired=True)
    following = with_changes(synthetic, new, renamed, gone)
    assert following.version == 2

    before = {row.id for row in places.rows("SELECT id FROM area")}
    assert places.load(following) == wrote(following, added=1, changed=1, retired=1)
    assert places.rows("""
        SELECT id, name_en, key_en, status, retired_at IS NOT NULL FROM area
        WHERE changed_in = 2 ORDER BY name_en = :third, name_en
    """, third=third.name_en) == [
        (renamed.id, "Sample K.R. Other", "sample kr other", "active", False),
        (new.id, "Sample New", "sample new", "active", False),
        (gone.id, third.name_en, comparison_key(third.name_en), "retired", True),
    ]  # fmt: skip
    kannada = {row.name_kn: row.key_kn for row in places.rows("SELECT name_kn, key_kn FROM area")}
    assert kannada == {name: comparison_key(name) for name in kannada}
    assert renamed.name_kn in kannada
    after = {row.id for row in places.rows("SELECT id FROM area")}
    assert after == before | {new.id}
    assert len(after) == 30_295

    stands = everything(places)
    assert places.load(following) == wrote(following)
    assert everything(places) == stands
    assert entries(places) == [
        asdict(loaded)
        for loaded in (
            wrote(base, added=272, aliases_added=219),
            wrote(synthetic, added=30_022),
            wrote(following, added=1, changed=1, retired=1),
            wrote(following),
        )
    ]


def test_live_takes_no_made_up_place(places: Places, base: PlaceList) -> None:
    """Neither as its first list nor later, and one made-up row in a list is enough."""
    mixed = replace_areas(PLACES, [replace(STATE, synthetic=False), DISTRICT])
    for listed in (PLACES, mixed):
        for first in (places.load, places.load_base):
            with pytest.raises(RefusedPlacesError, match="live takes no made-up place"):
                first(listed, live=True)
    assert (places.rows("SELECT FROM area"), entries(places)) == ([], [])

    places.load_base(base, live=True)
    before = everything(places)
    for listed in (PLACES, mixed):
        with pytest.raises(RefusedPlacesError, match="live takes no made-up place"):
            places.load(listed, live=True)
    assert everything(places) == before
    assert len(entries(places)) == 1


def test_a_place_is_retired_and_can_come_back(places: Places) -> None:
    places.load(PLACES)
    second = with_changes(
        PLACES, replace(WARD, retired=True), replace(VILLAGE, name_en="Sample other name")
    )
    assert places.load(second) == wrote(second, changed=1, retired=1)
    query = "SELECT status, retired_at, changed_in FROM area WHERE id = :id"
    (retired,) = places.rows(query, id=WARD.id)
    assert (retired.status, retired.changed_in) == ("retired", 2)
    assert places.load(second) == wrote(second)

    third = with_changes(second, replace(WARD, retired=True, name_en="Sample ward, once"))
    assert places.load(third) == wrote(third, changed=1)
    assert places.rows(query, id=WARD.id) == [("retired", retired.retired_at, 3)]
    fourth = with_changes(third, WARD)
    assert places.load(fourth) == wrote(fourth, changed=1)
    assert places.rows(query, id=WARD.id) == [("active", None, 4)]


def test_another_name_that_left_the_files_is_not_searched_until_it_comes_back(
    places: Places,
) -> None:
    places.load(PLACES)
    assert places.rows("SELECT id, alias, alias_key, kind FROM area_alias") == [
        (ALIAS.id, "Sample of Old", "sample of old", "former_name")
    ]
    query = "SELECT status, changed_in FROM area_alias WHERE id = :id"
    assert places.rows(query, id=ALIAS.id) == [("active", 1)]
    other = Alias(DISTRICT.id, "Sample S.D.", "short_form", 2)
    # The place of a name that left has the new version, so that the list has it too.
    without_it = with_changes(PLACES, DISTRICT)
    second = PlaceList(LIST_ID, without_it.areas, (other,))
    loaded = places.load(second)
    assert (loaded.aliases_added, loaded.aliases_retired) == (1, 1)
    assert places.rows(query, id=ALIAS.id) == [("retired", 2)]
    assert places.load(second) == wrote(second)

    third = PlaceList(LIST_ID, second.areas, (other, replace(ALIAS, changed_in=3)))
    assert places.load(third) == wrote(third, aliases_added=1)
    assert places.rows(query, id=ALIAS.id) == [("active", 3)]


def test_another_name_alone_makes_a_new_version(places: Places) -> None:
    places.load(PLACES)
    second = PlaceList(LIST_ID, PLACES.areas, (ALIAS, Alias(TALUK.id, "Sample", "short_form", 2)))
    assert second.version == 2
    assert places.load(second) == wrote(second, aliases_added=1)
    with pytest.raises(RefusedPlacesError, match="at version 1, and version 2 is loaded"):
        places.load(PLACES)


def test_a_checked_name_and_another_code_are_no_news_for_phones(places: Places) -> None:
    places.load(PLACES)
    checked = replace(VILLAGE, kn_reviewed=True)
    query = "SELECT kn_review, source_code, changed_in FROM area WHERE id = :id"
    for now, stands in (
        (checked, ("reviewed", None, 1)),
        (replace(checked, source_code="SYN-7"), ("reviewed", "SYN-7", 1)),
        (VILLAGE, ("awaiting", None, 1)),
    ):
        listed = replace_areas(PLACES, [now if area == VILLAGE else area for area in PLACES.areas])
        assert places.load(listed) == wrote(PLACES, changed=1)
        assert places.rows(query, id=VILLAGE.id) == [stands]
        assert places.load(listed) == wrote(PLACES)


def test_the_number_of_a_change_never_goes_down(places: Places) -> None:
    """A phone that has version 1 hears of the other name, whatever number later files give it."""
    places.load(PLACES)
    renamed = replace(VILLAGE, name_en="Sample other name")
    second = with_changes(PLACES, renamed)
    places.load(second)
    third = with_changes(second, WARD)
    older = replace(renamed, source_code="SYN-7")
    areas = [older if area.id == VILLAGE.id else area for area in third.areas]
    assert places.load(replace_areas(third, areas)) == wrote(third, changed=2)
    query = "SELECT source_code, changed_in FROM area WHERE id = :id"
    assert places.rows(query, id=VILLAGE.id) == [("SYN-7", 2)]


def _unstamped(*changed: Area) -> Change:
    new = {area.id: area for area in changed}

    def change(listed: PlaceList) -> PlaceList:
        rest = [new.pop(area.id, area) for area in listed.areas]
        return replace_areas(listed, [*rest, *new.values()])

    return change


def _with_other_name(*, changed_in: int) -> Change:
    other = Alias(TALUK.id, "Sample", "short_form", changed_in)
    return lambda listed: PlaceList(listed.id, listed.areas, (ALIAS, other))


@pytest.mark.parametrize(
    ("change", "said"),
    [
        (_unstamped(replace(VILLAGE, name_kn="ಮಾದರಿ")), "village Sample village"),
        (_unstamped(replace(VILLAGE, retired=True)), "is new or changed, and not stamped"),
        (_unstamped(place("ward", "ward 2", STATE, DISTRICT, TALUK, HOBLI)), "ward Sample ward 2"),
        (lambda listed: without(listed, WARD), "rows are gone, and that is not stamped"),
        (lambda listed: PlaceList(listed.id, listed.areas, ()), "rows are gone"),
        # A file of the next version that was cut off. What it still holds is stamped.
        (
            lambda listed: with_changes(
                without(listed, WARD), replace(VILLAGE, name_en="Sample next name")
            ),
            r"ward Sample ward \(.*\) is gone. A row stays, as retired",
        ),
        (_with_other_name(changed_in=1), "is new, and not stamped"),
        # The number that every phone has already.
        (_with_other_name(changed_in=2), "is new, and not stamped"),
        # It is stamped, and still another place.
        (
            lambda listed: with_changes(
                listed, replace(VILLAGE, hobli_id=OTHER_HOBLI.id, parent_id=OTHER_HOBLI.id)
            ),
            "changed its level or what it lies in",
        ),
        (lambda listed: with_changes(listed, replace(WARD, level="village")), "changed its level"),
        # Files that somebody did not bring up to date.
        (
            lambda listed: replace_areas(
                listed, [replace(area, changed_in=min(area.changed_in, 1)) for area in listed.areas]
            ),
            "at version 1, and version 2 is loaded. Take the newest",
        ),
        (
            lambda _: PlaceList(BASE, (STATE, replace(DISTRICT, changed_in=9)), ()),
            "synthetic-9 is loaded, and base alone would retire every place of it",
        ),
    ],
)
def test_a_load_that_phones_would_not_hear_of_is_refused(
    places: Places, change: Change, said: str
) -> None:
    listed = with_changes(PLACES, replace(OTHER_VILLAGE, name_en="Sample other name"))
    places.load(listed)
    before = everything(places)
    with pytest.raises(RefusedPlacesError, match=said):
        places.load(change(listed))
    assert everything(places) == before
    assert len(entries(places)) == 1


def fixed_places() -> list[Area]:
    """The state, the districts and the taluks, which belong to every list."""
    return [
        replace(area, list_id=BASE, synthetic=False)
        for area in PLACES.areas
        if area.level in ("state", "district", "taluk")
    ]


def test_a_taluk_keeps_its_id_on_a_server_without_a_list_too(places: Places) -> None:
    """No phone asks it for changes yet, but roles, counts and the map hold the ID."""
    fixed = fixed_places()
    base = PlaceList(BASE, tuple(fixed), PLACES.aliases)
    places.load_base(base)
    before = everything(places)
    another = replace(TALUK, id=uuid.uuid4(), list_id=BASE, synthetic=False)
    areas = [another if area.id == TALUK.id else area for area in fixed]
    for listed in (replace_areas(PLACES, areas), replace_areas(base, areas)):
        with pytest.raises(RefusedPlacesError, match=rf"taluk Sample taluk \({TALUK.id}\) is gone"):
            places.load(listed)
    assert everything(places) == before


def test_a_server_without_a_list_has_what_the_files_say(places: Places) -> None:
    """Nothing has to be stamped for it."""
    base = PlaceList(BASE, tuple(fixed_places()), PLACES.aliases)
    places.load_base(base)
    assert places.load(PlaceList(BASE, base.areas, ())) == wrote(base, aliases_retired=1)
    assert places.load(base) == wrote(base, aliases_added=1)
    assert places.rows("SELECT status, changed_in FROM area_alias") == [("active", 1)]


def test_a_list_can_take_the_place_of_another(places: Places) -> None:
    """As the official one does on a server for tests. The districts and taluks stay."""
    fixed = fixed_places()
    first = replace_areas(PLACES, [*fixed, *PLACES.areas[len(fixed) :]])
    places.load(first)
    with pytest.raises(RefusedPlacesError, match="rows are gone, and that is not stamped"):
        places.load(PlaceList("synthetic-8", tuple(fixed), PLACES.aliases))
    hobli = replace(
        place("hobli", "hobli of the second", STATE, DISTRICT, TALUK), list_id="synthetic-8"
    )
    second = PlaceList("synthetic-8", (*fixed, replace(hobli, changed_in=2)), PLACES.aliases)
    assert places.load(second) == wrote(second, added=1, retired=5)
    assert places.rows("""
        SELECT list_id, status, changed_in, count(*) FROM area GROUP BY 1, 2, 3 ORDER BY 1
    """) == [
        ("base", "active", 1, 5),
        ("synthetic-8", "active", 2, 1),
        ("synthetic-9", "retired", 2, 5),
    ]
    assert places.rows("SELECT value, updated_by FROM config WHERE key = 'places_list_id'") == [
        ("synthetic-8", OPERATOR.label)
    ]
    # Again, and no place of the first list is retired a second time.
    before = everything(places)
    assert places.load(second) == wrote(second)
    assert everything(places) == before
    # And not back: what the phones of the first list have is older than this server.
    with pytest.raises(RefusedPlacesError, match="version 2 is loaded"):
        places.load(first)


@pytest.mark.parametrize(("way", "finds"), [(Places.load, wrote(PLACES)), (Places.load_base, None)])
def test_one_load_waits_for_the_other(
    places: Places, way: Callable[[Places, PlaceList], Loaded | None], finds: Loaded | None
) -> None:
    """Both write the same list. The second compares with what the first one left there."""
    second_is_done = threading.Event()

    def load_second() -> Loaded | None:
        try:
            return way(places, PLACES)
        finally:
            second_is_done.set()

    with ThreadPoolExecutor(1) as pool:
        with acting_as(OPERATOR), transaction(places.engine) as db:
            first = loader.load(db, PLACES, live=False)
            second = pool.submit(load_second)
            assert not second_is_done.wait(0.5)
        assert second.result(timeout=10) == finds
    assert first == wrote(PLACES, added=10, aliases_added=1)
    assert OTHER_DISTRICT.id in {row.id for row in places.rows("SELECT id FROM area")}


def test_the_entry_holds_no_name(places: Places) -> None:
    places.load(PLACES)
    ((said,),) = places.rows("SELECT row_to_json(audit_event)::text FROM audit_event")
    assert "Sample" not in said
    assert json.loads(said)["detail"] == asdict(wrote(PLACES, added=10, aliases_added=1))
