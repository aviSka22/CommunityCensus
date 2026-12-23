"""What a phone gets when it asks for the places that changed since the version that it has."""

import random
import re
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field, replace
from typing import Any

import httpx2
import psycopg
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, event
from tools.load.seed_phones import seed_phones
from tools.synthetic.place_list import with_place_list

from app.core.actor import acting_as
from app.core.areas import routes
from app.core.place_files import (
    IN_THIS_REPOSITORY,
    Alias,
    Area,
    PlaceList,
    in_folder,
    read_places,
)
from app.core.routes.declaration import declaration_of
from app.core.settings.change import change as change_setting
from tests.areas.conftest import OPERATOR, Places
from tests.areas.samples import (
    ALIAS,
    DISTRICT,
    HOBLI,
    LIST_ID,
    OTHER_VILLAGE,
    PLACES,
    STATE,
    TALUK,
    VILLAGE,
    WARD,
    place,
    with_changes,
)
from tests.conftest import ErrorBodyCheck
from tests.databases import CensusDatabase

PATH = "/v1/reference/places"

type Json = dict[str, Any]
type Statement = tuple[str, Any]


@dataclass
class Phone:
    """A member's phone. It holds its list by the rules that the contract gives a phone."""

    client: TestClient
    token: str
    list_id: str = LIST_ID
    version: int = 0
    rows: dict[str, Json] = field(default_factory=dict)
    # The pages so far of a fetch that is not finished, and where the next one begins.
    staging: dict[str, Json] = field(default_factory=dict)
    after: str | None = None

    def ask(self, **query: object) -> httpx2.Response:
        """For the list and the version that it has, unless the test says more."""
        asked = {"list_id": self.list_id, "since": self.version, **query}
        return self.client.get(
            PATH,
            params={name: str(value) for name, value in asked.items() if value is not None},
            headers={"Authorization": f"Bearer {self.token}"},
        )

    def page(self, **query: object) -> Json:
        answer = self.ask(**query)
        assert answer.status_code == 200, answer.text
        page: Json = answer.json()
        assert set(page) == {"list_id", "version", "has_more", "next_after", "areas", "aliases"}
        assert page["has_more"] == (page["next_after"] is not None)
        for kind in ("areas", "aliases"):
            told = [(row["changed_in"], row["id"]) for row in page[kind]]
            assert told == sorted(told)
        return page

    def fetch(self, limit: int | None = None) -> bool:
        """One page. Whether there are more. Nothing is applied before the last one is there."""
        page = self.page(after=self.after, limit=limit)
        rows = [*page["areas"], *page["aliases"]]
        assert len(rows) <= (limit or 500)
        assert all(row["changed_in"] > self.version for row in rows)
        # A row that comes twice changed in between: the later one counts.
        self.staging |= {row["id"]: row for row in rows}
        self.after = page["next_after"]
        if not page["has_more"]:
            self.rows |= self.staging
            self.version = page["version"]
            self.stop()
        return self.after is not None

    def stop(self) -> None:
        """The fetch ends here. The next one begins from the version that the phone has."""
        self.staging, self.after = {}, None

    def catch_up(self, limit: int | None = None) -> None:
        while self.fetch(limit):
            pass


def as_told(places: PlaceList) -> dict[str, Json]:
    """Every row of a list, as a phone holds it."""
    areas = {
        str(area.id): {
            "id": str(area.id),
            "level": area.level,
            "parent_id": area.parent_id and str(area.parent_id),
            "district_id": area.district_id and str(area.district_id),
            "taluk_id": area.taluk_id and str(area.taluk_id),
            "hobli_id": area.hobli_id and str(area.hobli_id),
            "name_kn": area.name_kn,
            "name_en": area.name_en,
            "status": "retired" if area.retired else "active",
            "changed_in": area.changed_in,
        }
        for area in places.areas
    }
    aliases = {
        str(alias.id): {
            "id": str(alias.id),
            "area_id": str(alias.area_id),
            "alias": alias.text,
            "status": "active",
            "changed_in": alias.changed_in,
        }
        for alias in places.aliases
    }
    return areas | aliases


@pytest.fixture
def phone(database_client: TestClient, engine: Engine) -> Phone:
    with acting_as(OPERATOR):
        (kept,) = seed_phones(engine, 1)
    return Phone(database_client, kept["access_token"])


@contextmanager
def statements(
    client: TestClient, then: Callable[[int], None] = lambda _count: None
) -> Iterator[list[Statement]]:
    """What the server asks its database for the places, with ``then`` after each statement."""
    assert isinstance(client.app, FastAPI)
    engine: Engine = client.app.state.engine
    found: list[Statement] = []

    def after(*given: Any) -> None:  # noqa: ANN401 - connection, cursor, statement, parameters
        statement, parameters = given[2:4]
        if re.search(r"\barea\b", statement):
            found.append((statement, parameters))
            then(len(found))

    event.listen(engine, "after_cursor_execute", after)
    try:
        yield found
    finally:
        event.remove(engine, "after_cursor_execute", after)


def test_a_place_and_another_name_of_one_come_as_the_list_has_them(
    phone: Phone, places: Places
) -> None:
    places.load(PLACES)
    page = phone.page(since=0)
    assert {name: page[name] for name in ("list_id", "version", "has_more", "next_after")} == {
        "list_id": LIST_ID, "version": 1, "has_more": False, "next_after": None,
    }  # fmt: skip
    assert {row["id"]: row for row in (*page["areas"], *page["aliases"])} == as_told(PLACES)
    (village,) = (row for row in page["areas"] if row["id"] == str(VILLAGE.id))
    assert village == {
        "id": str(VILLAGE.id),
        "level": "village",
        "parent_id": str(HOBLI.id),
        "district_id": str(DISTRICT.id),
        "taluk_id": str(TALUK.id),
        "hobli_id": str(HOBLI.id),
        "name_kn": "ಮಾದರಿ (village)",
        "name_en": "Sample village",
        "status": "active",
        "changed_in": 1,
    }
    assert page["aliases"] == [
        {
            "id": str(ALIAS.id),
            "area_id": str(DISTRICT.id),
            "alias": "Sample of Old",
            "status": "active",
            "changed_in": 1,
        }
    ]
    # Three bytes for a Kannada letter, not the six of an escape.
    assert "ಮಾದರಿ" in phone.ask(since=0).text


def test_a_phone_that_has_the_version_costs_one_look(phone: Phone, places: Places) -> None:
    places.load(PLACES)
    nothing = {
        "list_id": LIST_ID, "version": 1, "has_more": False, "next_after": None, "areas": [],
        "aliases": [],
    }  # fmt: skip
    with statements(phone.client) as asked:
        assert phone.page(since=1) == nothing
    assert len(asked) == 1


def test_a_server_without_a_place_tells_nothing(phone: Phone) -> None:
    phone.list_id = "base"
    assert phone.page(since=0) == {
        "list_id": "base", "version": 0, "has_more": False, "next_after": None, "areas": [],
        "aliases": [],
    }  # fmt: skip


def test_one_added_one_renamed_and_one_retired_are_all_that_is_told(
    phone: Phone, places: Places
) -> None:
    places.load(PLACES)
    phone.catch_up()
    new = place("village", "new village", STATE, DISTRICT, TALUK, HOBLI)
    renamed = replace(VILLAGE, name_en="Sample renamed")
    retired = replace(WARD, retired=True)
    changed = with_changes(PLACES, new, renamed, retired)
    places.load(changed)
    page = phone.page()
    assert {row["id"]: (row["name_en"], row["status"]) for row in page["areas"]} == {
        str(new.id): ("Sample new village", "active"),
        str(VILLAGE.id): ("Sample renamed", "active"),
        str(WARD.id): ("Sample ward", "retired"),
    }
    assert (page["version"], page["aliases"]) == (2, [])
    phone.catch_up()
    assert phone.rows == as_told(changed)


def test_the_length_of_a_page(phone: Phone, places: Places) -> None:
    """Ten places and one other name of a place count alike."""
    places.load(PLACES)

    def lengths(limit: int | None) -> list[int]:
        phone.stop()
        phone.version = 0
        found = []
        more = True
        while more:
            before = len(phone.staging)
            page = phone.page(after=phone.after, limit=limit)
            more = phone.fetch(limit)
            found.append(len(page["areas"]) + len(page["aliases"]))
            assert not more or len(phone.staging) == before + found[-1]
        assert phone.rows == as_told(PLACES)
        return found

    assert lengths(None) == [11]
    assert lengths(1000) == [11]
    assert lengths(11) == [11]
    assert lengths(10) == [10, 1]
    assert lengths(4) == [4, 4, 3]
    assert lengths(1) == [1] * 11


def test_a_page_is_as_long_as_the_setting_says(phone: Phone, places: Places) -> None:
    places.load(PLACES)
    with acting_as(OPERATOR):
        change_setting(places.engine, "places_page_size", 6)
    page = phone.page()
    assert (len(page["areas"]) + len(page["aliases"]), page["has_more"]) == (6, True)


def test_30000_places_come_in_pages_with_no_gap_and_no_repeat(
    phone: Phone, places: Places, database: CensusDatabase
) -> None:
    made_up = read_places(with_place_list(in_folder(IN_THIS_REPOSITORY)), "synthetic-1")
    places.load(made_up)
    phone.list_id = "synthetic-1"
    with statements(phone.client) as asked:
        found = []
        more = True
        while more:
            page = phone.page(after=phone.after)
            found += [row["id"] for row in (*page["areas"], *page["aliases"])]
            phone.staging |= {row["id"]: row for row in (*page["areas"], *page["aliases"])}
            phone.after, more = page["next_after"], page["has_more"]
    assert len(found) == len(set(found)) == len(made_up.areas) + len(made_up.aliases)
    assert len(made_up.areas) > 30_000
    assert phone.staging == as_told(made_up)
    # The version and the page, for each of them.
    assert len(asked) == 2 * -(-len(found) // 500)

    # The version is at the end of the two indexes. Every page is read from them, as far as it goes
    # and in their order.
    with psycopg.connect(database.admin, autocommit=True) as admin:
        admin.execute("ANALYZE area")
        admin.execute("ANALYZE area_alias")
        version, *pages = asked[0], asked[1], asked[-1]
        for statement, parameters in (version, *pages):
            plan = " ".join(
                line for (line,) in admin.execute(f"EXPLAIN {statement}", parameters).fetchall()
            )
            way = "Index Only Scan Backward" if statement == version[0] else "Index Scan"
            assert f"{way} using area_changed_idx" in plan
            assert f"{way} using area_alias_changed_idx" in plan
            assert "Seq Scan on area" not in plan
            assert "Sort  (" not in plan


def test_a_load_between_two_pages_loses_no_row(phone: Phone, places: Places) -> None:
    places.load(PLACES)
    assert phone.fetch(limit=5)
    told = [area for area in PLACES.areas if str(area.id) in phone.staging]
    to_come = [area for area in PLACES.areas if str(area.id) not in phone.staging]
    # One that the phone was told already, one that was still to come, and a new one.
    changed = with_changes(
        PLACES,
        replace(told[0], name_en="Sample told twice"),
        replace(to_come[0], retired=True),
        place("village", "new village", STATE, DISTRICT, TALUK, HOBLI),
    )
    places.load(changed)
    phone.catch_up(limit=5)
    assert phone.version == 2
    assert phone.rows == as_told(changed)
    assert phone.page()["areas"] == []


@pytest.mark.parametrize("look", [1, 2])
def test_a_load_in_the_middle_of_a_page_loses_no_row(
    phone: Phone, places: Places, look: int
) -> None:
    """It ends just after the server has looked at the places once, or twice, for one page."""
    places.load(PLACES)
    phone.catch_up()
    first = with_changes(PLACES, replace(VILLAGE, name_en="Sample first"))
    second = with_changes(first, replace(WARD, name_en="Sample second"))
    places.load(first)

    def load(looks: int) -> None:
        if looks == look:
            places.load(second)

    with statements(phone.client, then=load) as asked:
        phone.catch_up()
    assert len(asked) == 2
    phone.catch_up()
    assert phone.version == 3
    assert phone.rows == as_told(second)


def test_another_list_in_the_middle_of_a_page_is_told_as_such(
    phone: Phone, places: Places, standard_error: ErrorBodyCheck
) -> None:
    """Its rows retire every village that the phone has, and they are not for this phone."""
    places.load(PLACES)
    phone.catch_up()
    renamed = with_changes(PLACES, replace(VILLAGE, name_en="Sample first"))
    places.load(renamed)
    fixed = [area for area in PLACES.areas if area.level in ("state", "district", "taluk")]
    other = with_changes(PlaceList("synthetic-8", renamed.areas, PLACES.aliases), *fixed)
    other = PlaceList(other.id, other.areas[: len(fixed)], other.aliases)

    def load(looks: int) -> None:
        if looks == 1:
            assert places.load(other).retired == len(PLACES.areas) - len(fixed)

    with statements(phone.client, then=load) as asked:
        answer = phone.ask()
    assert len(asked) == 2
    assert answer.status_code == 409
    assert standard_error(answer.json())["code"] == "list_mismatch"


@pytest.mark.parametrize("since", ["-1", "x", "", "1.5", "0x1", "2", "9223372036854775808", "0;1"])
def test_a_version_that_this_server_never_had_is_told_as_such(
    phone: Phone, places: Places, standard_error: ErrorBodyCheck, since: str
) -> None:
    """The list is at version 1. A phone with a newer one keeps it."""
    places.load(PLACES)
    answer = phone.ask(since=since)
    assert answer.status_code == 400
    assert standard_error(answer.json())["code"] == "bad_marker"


@pytest.mark.parametrize(
    "after",
    [
        "", "x", "3", "3.", f"{VILLAGE.id}", f"3.{VILLAGE.id.hex}", f"3.{VILLAGE.id}x",
        f" 3.{VILLAGE.id}", f"03.{VILLAGE.id}", f"-3.{VILLAGE.id}", f"3.{str(VILLAGE.id).upper()}",
        # What the phone has already, and what this server does not have.
        f"2.{VILLAGE.id}", f"4.{VILLAGE.id}", f"999999999.{VILLAGE.id}", f"{10**30}.{VILLAGE.id}",
    ],
)  # fmt: skip
def test_a_place_in_the_pages_that_was_never_given_is_told_as_such(
    phone: Phone, places: Places, standard_error: ErrorBodyCheck, after: str
) -> None:
    places.load(with_changes(with_changes(PLACES, VILLAGE), VILLAGE))
    assert phone.ask(since=2, after=f"3.{VILLAGE.id}").status_code == 200
    answer = phone.ask(since=2, after=after)
    assert answer.status_code == 400
    assert standard_error(answer.json())["code"] == "bad_marker"


def test_a_phone_with_another_list_is_told_so(
    phone: Phone, places: Places, standard_error: ErrorBodyCheck
) -> None:
    places.load(PLACES)
    for other in ("base", "karnataka-1", "", LIST_ID.upper(), f"{LIST_ID} "):
        # Whatever the version: it counts only within one list.
        for since in (0, 1, 7):
            answer = phone.ask(list_id=other, since=since)
            assert answer.status_code == 409
            assert standard_error(answer.json())["code"] == "list_mismatch"


@pytest.mark.parametrize(
    ("query", "fault"),
    [
        ({"limit": 0}, {"path": "query.limit", "reason": "out_of_range"}),
        ({"limit": 1001}, {"path": "query.limit", "reason": "out_of_range"}),
        ({"limit": "x"}, {"path": "query.limit", "reason": "malformed"}),
        ({"since": None}, {"path": "query.since", "reason": "missing"}),
        ({"list_id": None}, {"path": "query.list_id", "reason": "missing"}),
    ],
)
def test_a_wrong_question_is_refused(
    phone: Phone, standard_error: ErrorBodyCheck, query: Json, fault: Json
) -> None:
    answer = phone.ask(**query)
    assert answer.status_code == 422
    error = standard_error(answer.json())
    assert (error["code"], error["fields"]) == ("invalid_request", [fault])


def test_only_a_member_who_is_signed_in_is_answered(
    database_client: TestClient, places: Places, standard_error: ErrorBodyCheck
) -> None:
    places.load(PLACES)
    with acting_as(OPERATOR):
        (kept,) = seed_phones(places.engine, 1)
    for headers in (
        {},
        {"Authorization": "Bearer cca_synthetic-token-0000000000000000000000"},
        {"X-Upload-Credential": kept["upload_credential"]},
    ):
        # The caller is asked for first: a stranger learns nothing about the list.
        for list_id, since in ((LIST_ID, "0"), ("other", "0"), (LIST_ID, "x")):
            answer = database_client.get(
                PATH, params={"list_id": list_id, "since": since}, headers=headers
            )
            assert answer.status_code == 401
            assert standard_error(answer.json())["code"] == "sign_in_required"
    declaration = declaration_of(routes.changed_places)
    assert declaration is not None
    assert (declaration.route_class, declaration.write) == ("member", False)


def test_the_same_question_has_the_same_answer_and_writes_nothing(
    phone: Phone, places: Places
) -> None:
    places.load(PLACES)
    everything = (
        "SELECT (SELECT count(*) FROM audit_event), (SELECT array_agg(a ORDER BY id) FROM area a),"
        " (SELECT array_agg(a ORDER BY id) FROM area_alias a)"
    )
    before = places.rows(everything)
    first, second = phone.ask(limit=3), phone.ask(limit=3)
    assert first.status_code == 200
    assert first.content == second.content
    assert places.rows(everything) == before


def test_a_database_that_is_away_is_told_as_such(
    client: TestClient, standard_error: ErrorBodyCheck
) -> None:
    answer = Phone(client, "cca_synthetic-token-0000000000000000000000").ask()
    assert answer.status_code == 503
    error = standard_error(answer.json())
    assert (error["code"], error["retry_after_seconds"]) == ("try_later", 30)


@pytest.mark.parametrize("seed", range(4))
def test_whatever_is_loaded_and_when_a_phone_ends_with_the_list_as_it_is(
    phone: Phone, places: Places, seed: int
) -> None:
    """Places are added, renamed, retired and taken back, and other names come and go, while the
    phone fetches page after page, stops in the middle and begins again.
    """
    chance = random.Random(seed)  # noqa: S311 - the same walk every time
    now = PLACES
    places.load(now)
    between_pages = names_gone = 0
    for step in range(80):
        if chance.random() < 0.4:
            between_pages += phone.after is not None
            now = _next_version(chance, now, step)
            names_gone += places.load(now).aliases_retired
        elif chance.random() < 0.1:
            phone.stop()
        else:
            phone.fetch(limit=chance.randint(1, 4))
            assert phone.version <= now.version
    phone.catch_up(limit=3)
    assert phone.version == now.version
    assert phone.rows == as_stored(places)
    assert (between_pages > 5, names_gone > 1) == (True, True)


def as_stored(places: Places) -> dict[str, Json]:
    """Every row of the two tables, as a phone holds it."""
    areas = places.rows("""
        SELECT id::text, level, parent_id::text, district_id::text, taluk_id::text, hobli_id::text,
            name_kn, name_en, status, changed_in
        FROM area
    """)
    aliases = places.rows(
        "SELECT id::text, area_id::text, alias, status, changed_in FROM area_alias"
    )
    return {row.id: dict(row._mapping) for row in (*areas, *aliases)}


def _next_version(chance: random.Random, now: PlaceList, step: int) -> PlaceList:
    def change(area: Area) -> Area:
        if chance.random() < 0.5:
            return replace(area, retired=not area.retired)
        return replace(area, name_en=f"Sample {step}")

    changed = [change(area) for area in chance.sample(now.areas, chance.randint(1, 4))]
    if chance.random() < 0.5:
        changed.append(place("village", f"village {step}", STATE, DISTRICT, TALUK, HOBLI))
    after = with_changes(now, *changed)
    # Another name comes, or comes back, or goes.
    alias = Alias(OTHER_VILLAGE.id, f"Sample {chance.randint(1, 3)}", "short_form", after.version)
    rest = tuple(other for other in now.aliases if other.id != alias.id)
    if len(rest) == len(now.aliases):
        rest = (*rest, alias)
    return replace(after, aliases=rest)
