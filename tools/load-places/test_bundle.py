"""The list of places that the app carries (S14, activity 8)."""

import re
import sqlite3
import statistics
import subprocess
import time
import uuid
from collections.abc import Iterator
from dataclasses import replace
from pathlib import Path

import pytest
from bundle import FORMAT, build
from tools.datadict.compare import DOCUMENT
from tools.synthetic.place_list import with_place_list

from app.core.place_files import IN_THIS_REPOSITORY, Area, PlaceList, in_folder, read_places
from app.core.text import word_keys

ROOT = Path(__file__).resolve().parents[2]

# The rule of the search: each typed word begins a word of the place. The app asks in this way.
_IN_TALUK = """
    SELECT id FROM place WHERE row_id IN (
        SELECT place_row FROM place_word
        WHERE level IN ('village', 'ward') AND taluk_row = :taluk
            AND word_key >= :first AND word_key < :first || char(0x10FFFF)
        INTERSECT
        SELECT place_row FROM place_word
        WHERE level IN ('village', 'ward') AND taluk_row = :taluk
            AND word_key >= :second AND word_key < :second || char(0x10FFFF)
    )
"""
_EVERYWHERE = """
    SELECT id FROM place WHERE row_id IN (
        SELECT place_row FROM place_word
        WHERE level = :level AND word_key >= :word AND word_key < :word || char(0x10FFFF)
    )
"""


@pytest.fixture(scope="module")
def places() -> PlaceList:
    return read_places(with_place_list(in_folder(IN_THIS_REPOSITORY)), "synthetic-1")


@pytest.fixture(scope="module")
def built(places: PlaceList, tmp_path_factory: pytest.TempPathFactory) -> Path:
    path = tmp_path_factory.mktemp("bundle") / "places.db"
    build(places, path)
    return path


@pytest.fixture
def database(built: Path) -> Iterator[sqlite3.Connection]:
    connection = sqlite3.connect(f"file:{built}?mode=ro", uri=True)
    yield connection
    connection.close()


def ids_of(database: sqlite3.Connection, query: str, given: dict[str, object]) -> set[uuid.UUID]:
    return {uuid.UUID(bytes=row[0]) for row in database.execute(query, given)}


def plan_of(database: sqlite3.Connection, query: str, given: dict[str, object]) -> str:
    # There is no other way to ask for a plan, and each query is a constant of this file.
    asked = f"EXPLAIN QUERY PLAN {query}"
    plan = database.execute(asked, given)  # nosemgrep: sqlalchemy-execute-raw-query
    return " ".join(row[3] for row in plan)


def named(places: PlaceList, level: str, name_en: str) -> Area:
    (area,) = (area for area in places.areas if (area.level, area.name_en) == (level, name_en))
    return area


def test_the_same_places_make_the_same_bytes_on_a_machine_that_has_only_python(
    built: Path, tmp_path: Path
) -> None:
    again = tmp_path / "app" / "places.db"
    command = ["python3", "-S", "-E", str(ROOT / "tools/load-places/build-bundle")]
    command += ["--out", str(again)]
    said = subprocess.run(command, check=True, capture_output=True, text=True).stdout
    assert "synthetic-1, version 1, 30294 places" in said
    assert again.read_bytes() == built.read_bytes()
    assert [path.name for path in again.parent.iterdir()] == ["places.db"]


def test_every_place_is_in_it_with_what_it_lies_in(
    places: PlaceList, database: sqlite3.Connection
) -> None:
    rows = database.execute(
        "SELECT row_id, id, level, parent_row, district_row, taluk_row, hobli_row, name_kn,"
        " name_en, status, changed_in FROM place ORDER BY row_id"
    ).fetchall()
    ids = {row[0]: uuid.UUID(bytes=row[1]) for row in rows}
    found = [
        (
            ids[row[0]],
            row[2],
            *(None if above is None else ids[above] for above in row[3:7]),
            *row[7:],
        )
        for row in rows
    ]
    assert found == [
        (
            area.id,
            area.level,
            area.parent_id,
            area.district_id,
            area.taluk_id,
            area.hobli_id,
            area.name_kn,
            area.name_en,
            "retired" if area.retired else "active",
            area.changed_in,
        )
        for area in places.areas
    ]
    assert all(row[3] is None or row[3] < row[0] for row in rows)
    assert database.execute("SELECT list_id, version FROM place_meta").fetchall() == [
        ("synthetic-1", 1)
    ]
    assert database.execute("PRAGMA user_version").fetchone() == (FORMAT,)
    assert database.execute("PRAGMA integrity_check").fetchone() == ("ok",)


def test_the_places_of_the_first_test_builds_keep_their_names_and_are_not_offered(
    database: sqlite3.Connection,
) -> None:
    rows = database.execute(
        "SELECT row_id, status FROM place WHERE name_en GLOB 'Sample * [0-9]*'"
    ).fetchall()
    assert [status for _, status in rows] == ["retired"] * 22
    offered = {row for (row,) in database.execute("SELECT place_row FROM place_word")}
    assert offered.isdisjoint(row for row, _ in rows)


@pytest.mark.parametrize(
    ("typed", "level", "name"),
    [
        ("bengaluru", "district", "Bengaluru North"),
        ("rural", "district", "Bengaluru North"),
        ("ramanagara", "district", "Bengaluru South"),
        ("ರಾಮನಗರ", "district", "Bengaluru South"),
        ("gulbarga", "taluk", "Kalaburagi"),
        ("kr", "taluk", "Krishnarajpet"),
        ("ಕೆಜಿಎಫ್", "taluk", "KGF (Kolar Gold Fields)"),
        ("fields", "taluk", "KGF (Kolar Gold Fields)"),
        ("ಸುರಪುರ", "taluk", "Shorapur"),
    ],
)
def test_a_district_or_taluk_is_found_by_each_of_its_names(
    places: PlaceList, database: sqlite3.Connection, typed: str, level: str, name: str
) -> None:
    found = ids_of(database, _EVERYWHERE, {"level": level, "word": typed})
    assert named(places, level, name).id in found


def test_a_word_says_whether_a_name_begins_with_it_and_whether_it_is_another_name(
    places: PlaceList, database: sqlite3.Connection
) -> None:
    """The app shows the hits that begin with what was typed first."""
    row = places.areas.index(named(places, "taluk", "KGF (Kolar Gold Fields)")) + 1
    words = database.execute(
        "SELECT word_key, first_word, from_alias FROM place_word WHERE place_row = ?", (row,)
    ).fetchall()
    assert {("kgf", 1, 0), ("kolar", 0, 0), ("ಕೆಜಿಎಫ್", 1, 1), ("ಗಣಿ", 0, 1)} <= set(words)


def test_the_file_says_which_version_it_has(places: PlaceList, tmp_path: Path) -> None:
    path = tmp_path / "places.db"
    state = replace(places.areas[0], changed_in=7)
    build(replace(places, areas=(state,), aliases=()), path)
    connection = sqlite3.connect(path)
    assert connection.execute("SELECT list_id, version FROM place_meta").fetchall() == [
        ("synthetic-1", 7)
    ]
    connection.close()


def test_a_search_finds_what_the_rule_says_by_index_and_at_once(
    places: PlaceList, database: sqlite3.Connection
) -> None:
    """In the taluk that has the most villages, with half-typed words of both scripts."""
    taluk = named(places, "taluk", "Savadatti")
    row_of = {area.id: row for row, area in enumerate(places.areas, start=1)}
    inside = [area for area in places.areas if area.taluk_id == taluk.id and area.hobli_id]
    assert len(inside) > 200
    for first, second in (("bi", "kel"), ("ಹಳೆ", "ಬ"), ("1", "ward"), ("ಹೊಸ್ಬೈ", "k")):
        given: dict[str, object] = {"taluk": row_of[taluk.id], "first": first, "second": second}
        expected = {
            area.id
            for area in inside
            for words in [[*word_keys(area.name_kn), *word_keys(area.name_en)]]
            if all(any(word.startswith(typed) for word in words) for typed in (first, second))
        }
        assert expected
        assert ids_of(database, _IN_TALUK, given) == expected
        plan = plan_of(database, _IN_TALUK, given)
        used = "PRIMARY KEY (level=? AND taluk_row=? AND word_key>? AND word_key<?)"
        assert plan.count(used) == 2
        assert "SCAN" not in plan
        assert median_of_100(database, _IN_TALUK, given) < 0.05

    given = {"level": "village", "word": "ka"}
    plan = plan_of(database, _EVERYWHERE, given)
    assert "place_word_everywhere (level=? AND word_key>? AND word_key<?)" in plan
    assert "SCAN" not in plan
    assert median_of_100(database, _EVERYWHERE, given) < 0.05


def median_of_100(database: sqlite3.Connection, query: str, given: dict[str, object]) -> float:
    took = []
    for _ in range(100):
        start = time.perf_counter()
        ids_of(database, query, given)
        took.append(time.perf_counter() - start)
    print(f"{statistics.median(took) * 1000:.2f} ms, {given}")
    return statistics.median(took)


def test_the_data_dictionary_describes_its_tables(database: sqlite3.Connection) -> None:
    _, part = DOCUMENT.read_text("utf-8").split("\n## Places file\n")
    part = part.split("\n## ")[0]
    described = {
        table.split("`")[1]: re.findall(r"^\| `(\w+)` \| (\w+) \| (yes|no) \|", table, re.MULTILINE)
        for table in part.split("\n### Places: ")[1:]
    }
    tables = [
        name for (name,) in database.execute("SELECT name FROM sqlite_schema WHERE type = 'table'")
    ]
    assert described == {
        table: [
            # SQLite calls the row number of a table a column that may be empty. It never is.
            (name, kind.lower(), "no" if must or is_key else "yes")
            for name, kind, must, is_key in database.execute(
                'SELECT name, type, "notnull", pk FROM pragma_table_info(?)', (table,)
            )
        ]
        for table in tables
    }
    assert f"at **format {FORMAT}** (`PRAGMA user_version`)" in part
