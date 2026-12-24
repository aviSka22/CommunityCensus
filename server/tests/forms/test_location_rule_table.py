"""What the database itself refuses in the table of the location rule."""

import uuid
from collections.abc import Iterator

import psycopg
import pytest
from psycopg import errors

from tests.areas.conftest import Places
from tests.areas.samples import DISTRICT, PLACES, STATE
from tests.databases import CensusDatabase
from tests.db.test_refusals import refusal
from tests.forms.conftest import Forms

NO_RIGHT = errors.InsufficientPrivilege.sqlstate
APPEND_ONLY = "CC001"
NEVER_BACK = "CC004"
REPLACE = "UPDATE location_rule SET status = 'replaced'"
# Each column that never changes, with another value.
CHANGES = {
    "id": "gen_random_uuid()",
    "area_id": f"'{DISTRICT.id}'",
    "rule": "'off'",
    "change_seq": "change_seq + 1",
    "source_hash": "repeat('1', 64)",
    "set_by": "'c.d'",
    "set_at": "set_at + interval '1 day'",
}
REFUSED = [
    *(f"UPDATE location_rule SET {column} = {value}" for column, value in CHANGES.items()),
    "DELETE FROM location_rule",
    "TRUNCATE location_rule CASCADE",
]


def adding(area_id: uuid.UUID, **other: str) -> str:
    given = {
        "rule": "'try'",
        "status": "'active'",
        "change_seq": "nextval('form_change_seq')",
        "source_hash": "repeat('0', 64)",
        **other,
    }
    return (
        f"INSERT INTO location_rule (area_id, {', '.join(given)}, set_by, set_at)"
        f" VALUES ('{area_id}', {', '.join(given.values())}, 'a.b', now())"
    )


@pytest.fixture
def app_login(database: CensusDatabase, forms: Forms) -> Iterator[psycopg.Connection]:
    """The application's own login, on a database where the state has a rule."""
    Places(forms.engine).load(PLACES)
    with psycopg.connect(database.app, autocommit=True) as connection:
        connection.execute(adding(STATE.id))
        yield connection


def test_a_rule_is_replaced_and_never_changed_or_removed(
    app_login: psycopg.Connection, database: CensusDatabase
) -> None:
    outcome = {attempt: refusal(app_login, attempt) for attempt in REFUSED}
    assert outcome == dict.fromkeys(REFUSED, NO_RIGHT)
    # The owner of the table has every right, and the triggers keep it back.
    with psycopg.connect(database.release, autocommit=True) as owner:
        outcome = {attempt: refusal(owner, attempt) for attempt in REFUSED}
    assert outcome == dict.fromkeys(REFUSED, APPEND_ONLY)
    columns = app_login.execute("SELECT * FROM location_rule").description
    assert {column.name for column in columns or ()} == {*CHANGES, "status"}


def test_a_replaced_rule_does_not_come_back(app_login: psycopg.Connection) -> None:
    attempts = {
        "UPDATE location_rule SET status = 'active'": NEVER_BACK,
        REPLACE: None,
        f"{REPLACE} ": NEVER_BACK,
        " UPDATE location_rule SET status = 'active'": NEVER_BACK,
    }
    assert {attempt: refusal(app_login, attempt) for attempt in attempts} == attempts


def test_a_place_has_one_rule_at_a_time(app_login: psycopg.Connection) -> None:
    unique, check = errors.UniqueViolation.sqlstate, errors.CheckViolation.sqlstate
    attempts = [
        (adding(STATE.id), unique),
        (adding(DISTRICT.id, rule="'required'"), None),
        (REPLACE, None),
        (adding(STATE.id, rule="'off'"), None),
        # Each change has a number of its own.
        (adding(DISTRICT.id, change_seq="1"), unique),
        (adding(uuid.UUID(int=1)), errors.ForeignKeyViolation.sqlstate),
        (adding(DISTRICT.id, rule="'always'"), check),
        (adding(DISTRICT.id, status="'later'"), check),
        (adding(DISTRICT.id, source_hash="'0'"), check),
    ]
    assert [refusal(app_login, attempt) for attempt, _ in attempts] == [
        expected for _, expected in attempts
    ]
    rows = app_login.execute("SELECT rule, status FROM location_rule ORDER BY change_seq")
    assert rows.fetchall() == [("try", "replaced"), ("required", "replaced"), ("off", "active")]
