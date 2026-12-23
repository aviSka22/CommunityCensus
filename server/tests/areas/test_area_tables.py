"""What the database itself refuses in the two tables of the places."""

import uuid
from collections.abc import Iterable, Iterator
from dataclasses import replace

import psycopg
import pytest
from psycopg import errors
from sqlalchemy.exc import IntegrityError

from app.core.place_files import Alias, Area
from tests.areas.conftest import Places
from tests.areas.samples import ALIAS, DISTRICT, HOBLI, PLACES, STATE, TALUK, VILLAGE, WARD
from tests.databases import CensusDatabase
from tests.db.test_refusals import MAY_UPDATE_SOME_COLUMNS, refusal

TABLES = ("area", "area_alias")
NO_RIGHT = errors.InsufficientPrivilege.sqlstate
APPEND_ONLY = "CC001"
# Another value of the same type.
ANOTHER = {
    "text": "coalesce({}, '') || 'x'",
    "integer": "{} + 1",
    "boolean": "NOT {}",
    "uuid": "gen_random_uuid()",
    "USER-DEFINED": "ST_Multi(ST_MakeEnvelope(75, 12, 76, 13, 4326))",
}
# Written by later stages, with the release login alone.
LATER = {"lgd_code", "kgis_code", "shape", "assembly_id", "lok_sabha_id"}


@pytest.fixture
def app_login(database: CensusDatabase, places: Places) -> Iterator[psycopg.Connection]:
    """The application's own login, on a database with a few places."""
    places.load(PLACES)
    with psycopg.connect(database.app, autocommit=True) as connection:
        yield connection


@pytest.fixture
def owner_login(database: CensusDatabase, places: Places) -> Iterator[psycopg.Connection]:
    """The login that owns the tables, and that no right keeps back."""
    places.load(PLACES)
    with psycopg.connect(database.release, autocommit=True) as connection:
        yield connection


def changes(connection: psycopg.Connection, table: str, columns: Iterable[str]) -> list[str]:
    """One statement for each of these columns."""
    kinds = dict(columns_of(connection, table))
    return [f"UPDATE {table} SET {name} = {ANOTHER[kinds[name]].format(name)}" for name in columns]


def columns_of(connection: psycopg.Connection, table: str) -> list[tuple[str, str]]:
    """Name and type of each."""
    return connection.execute(
        "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = %s"
        " ORDER BY ordinal_position",
        (table,),
    ).fetchall()


def fixed_columns(connection: psycopg.Connection, table: str) -> list[str]:
    may_change = MAY_UPDATE_SOME_COLUMNS[table] | LATER
    return [name for name, _ in columns_of(connection, table) if name not in may_change]


def removals(table: str) -> list[str]:
    return [f"DELETE FROM {table}", f"TRUNCATE {table} CASCADE"]


def outcomes(connection: psycopg.Connection, attempts: list[str]) -> dict[str, str | None]:
    return {attempt: refusal(connection, attempt) for attempt in attempts}


def insert(places: Places, area: Area) -> None:
    """One more place like this, past the loader and its checks."""
    places.rows(
        "INSERT INTO area (id, level, parent_id, district_id, taluk_id, hobli_id, name_kn, name_en,"
        " key_kn, key_en, kn_review, status, synthetic, list_id, changed_in)"
        " VALUES (gen_random_uuid(), :level, :parent, :district, :taluk, :hobli, 'x', 'x', 'x',"
        " 'x', 'awaiting', 'active', true, 'synthetic-9', 1) RETURNING id",
        level=area.level,
        parent=area.parent_id,
        district=area.district_id,
        taluk=area.taluk_id,
        hobli=area.hobli_id,
    )


def test_nothing_is_deleted_and_no_place_becomes_another(app_login: psycopg.Connection) -> None:
    attempts = [attempt for table in TABLES for attempt in removals(table)]
    for table in TABLES:
        attempts += changes(app_login, table, fixed_columns(app_login, table))
    attempts += changes(app_login, "area", sorted(LATER))
    assert outcomes(app_login, attempts) == dict.fromkeys(attempts, NO_RIGHT)
    for column in ("id", "level", "parent_id", "district_id", "taluk_id", "hobli_id"):
        assert any(attempt.startswith(f"UPDATE area SET {column} ") for attempt in attempts)


def test_the_triggers_keep_the_owner_of_the_tables_back_too(
    owner_login: psycopg.Connection,
) -> None:
    attempts = [attempt for table in TABLES for attempt in removals(table)]
    for table in TABLES:
        attempts += changes(owner_login, table, fixed_columns(owner_login, table))
    assert outcomes(owner_login, attempts) == dict.fromkeys(attempts, APPEND_ONLY)


def test_what_later_stages_write_can_be_written_by_the_owner_of_the_tables(
    owner_login: psycopg.Connection,
) -> None:
    attempts = changes(owner_login, "area", sorted(LATER))
    # Twice: the second time there is a shape to compare.
    for _ in range(2):
        assert outcomes(owner_login, attempts) == dict.fromkeys(attempts)


def test_a_place_is_renamed_reviewed_and_retired_and_a_mistake_is_mended(
    app_login: psycopg.Connection,
) -> None:
    attempts = [
        f"UPDATE area SET {change}, changed_in = changed_in + 1 WHERE id = '{VILLAGE.id}'"
        for change in (
            "name_kn = name_kn || 'x', key_kn = key_kn || 'x', source_code = '1'",
            "name_en = name_en || 'x', key_en = key_en || 'x', kn_review = 'reviewed'",
            "status = 'retired', retired_at = now()",
            "status = 'active', retired_at = NULL",
        )
    ]
    attempts += [f"UPDATE area_alias SET status = '{to}'" for to in ("retired", "active")]
    assert outcomes(app_login, attempts) == dict.fromkeys(attempts)


def test_a_retired_place_and_no_other_has_the_time_of_it(app_login: psycopg.Connection) -> None:
    attempts = ["UPDATE area SET status = 'retired'", "UPDATE area SET retired_at = now()"]
    assert outcomes(app_login, attempts) == dict.fromkeys(attempts, errors.CheckViolation.sqlstate)


def test_a_word_or_number_that_means_nothing_is_refused(
    app_login: psycopg.Connection, places: Places
) -> None:
    nickname = f"(gen_random_uuid(), '{TALUK.id}', 'x', 'x', 'nickname', 'active', 1)"
    attempts = [f"UPDATE {table} SET status = 'gone'" for table in TABLES]
    attempts += [f"UPDATE {table} SET changed_in = 0" for table in TABLES]
    attempts += [
        "UPDATE area SET kn_review = 'perhaps'", f"INSERT INTO area_alias VALUES {nickname}"
    ]  # fmt: skip
    assert outcomes(app_login, attempts) == dict.fromkeys(attempts, errors.CheckViolation.sqlstate)
    with pytest.raises(IntegrityError, match="area_level_check"):
        insert(places, replace(HOBLI, level="town"))


@pytest.mark.parametrize(
    ("area", "wrong"),
    [
        (STATE, {"parent_id": STATE.id}),
        (DISTRICT, {"parent_id": None}),
        (DISTRICT, {"district_id": DISTRICT.id}),
        (TALUK, {"district_id": None}),
        (TALUK, {"parent_id": STATE.id}),
        (TALUK, {"taluk_id": TALUK.id}),
        (HOBLI, {"taluk_id": None}),
        (HOBLI, {"parent_id": DISTRICT.id}),
        (HOBLI, {"hobli_id": HOBLI.id}),
        (VILLAGE, {"district_id": None}),
        (VILLAGE, {"taluk_id": None}),
        (VILLAGE, {"parent_id": TALUK.id}),
        # A household holds all four, so a village or ward has a hobli too.
        (VILLAGE, {"parent_id": TALUK.id, "hobli_id": None}),
        (WARD, {"parent_id": TALUK.id, "hobli_id": None}),
        (VILLAGE, {"hobli_id": None}),
    ],
)
def test_a_place_names_all_that_it_lies_in(
    places: Places, area: Area, wrong: dict[str, uuid.UUID | None]
) -> None:
    places.load(PLACES)
    insert(places, area)
    with pytest.raises(IntegrityError, match="area_names_what_it_lies_in"):
        insert(places, replace(area, **wrong))  # type: ignore[arg-type]


def test_a_place_lies_in_places_that_there_are(places: Places) -> None:
    places.load(PLACES)
    nowhere = uuid.uuid4()
    with pytest.raises(IntegrityError, match="area_parent_id_fkey"):
        insert(places, replace(VILLAGE, hobli_id=nowhere, parent_id=nowhere))
    with pytest.raises(IntegrityError, match="area_alias_area_id_fkey"):
        places.rows(
            "INSERT INTO area_alias VALUES (gen_random_uuid(), :area, 'x', 'x', 'short_form',"
            " 'active', 1) RETURNING id",
            area=nowhere,
        )


def test_no_question_that_the_plan_names_reads_a_whole_table(places: Places) -> None:
    found = places.rows(
        "SELECT tablename, substring(indexdef FROM '[(](.*)[)]') FROM pg_indexes"
        " WHERE tablename IN ('area', 'area_alias')"
    )
    assert {
        ("area", "parent_id"),
        ("area", "level, status"),
        ("area", "taluk_id, level"),
        ("area", "changed_in, id"),
        ("area_alias", "alias_key"),
        ("area_alias", "area_id, alias_key"),
        ("area_alias", "changed_in, id"),
    } <= {tuple(row) for row in found}


def test_a_place_has_another_name_once(places: Places) -> None:
    places.load(PLACES)
    again = Alias(DISTRICT.id, ALIAS.text.upper(), "short_form", 1)
    assert again.key == ALIAS.key
    with pytest.raises(IntegrityError, match="area_alias"):
        places.rows(
            "INSERT INTO area_alias VALUES (gen_random_uuid(), :area, :text, :key, :kind,"
            " 'active', 1) RETURNING id",
            area=again.area_id,
            text=again.text,
            key=again.key,
            kind=again.kind,
        )
