"""What the database itself refuses in the five tables of the form."""

from collections.abc import Iterator

import psycopg
import pytest
from psycopg import errors

from tests.databases import CensusDatabase
from tests.db.test_refusals import MAY_UPDATE_SOME_COLUMNS, refusal
from tests.forms.conftest import Forms
from tests.forms.samples import VERSION_2

TABLES = ("consent_notice", "form_version", "option", "question", "sub_community")
NO_RIGHT = errors.InsufficientPrivilege.sqlstate
APPEND_ONLY = "CC001"
NEVER_BACK = "CC004"
# Another value of the same type.
ANOTHER = {
    "text": "{} || 'x'",
    "integer": "coalesce({}, 0) + 1",
    "bigint": "{} + 1",
    "boolean": "NOT {}",
    "timestamp with time zone": "coalesce({}, now()) + interval '1 day'",
}


@pytest.fixture
def app_login(database: CensusDatabase, forms: Forms) -> Iterator[psycopg.Connection]:
    """The application's own login. Version 1 is in use and version 2 is being tried out."""
    forms.load_base()
    forms.load(VERSION_2)
    with psycopg.connect(database.app, autocommit=True) as connection:
        yield connection


@pytest.fixture
def owner_login(database: CensusDatabase) -> Iterator[psycopg.Connection]:
    """The login that owns the tables, and that no right keeps back."""
    with psycopg.connect(database.release, autocommit=True) as connection:
        yield connection


def columns_of(connection: psycopg.Connection, table: str) -> dict[str, str]:
    """Name and type of each."""
    rows = connection.execute(
        "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = %s",
        (table,),
    )
    return dict(rows.fetchall())


def changes(connection: psycopg.Connection, table: str, *, fixed: bool) -> list[str]:
    """One statement for each column that may never change, or for each that may."""
    return [
        f"UPDATE {table} SET {name} = {ANOTHER[kind].format(name)}"
        for name, kind in columns_of(connection, table).items()
        if (name not in MAY_UPDATE_SOME_COLUMNS[table]) == fixed
    ]


def removals(table: str) -> list[str]:
    return [f"DELETE FROM {table}", f"TRUNCATE {table} CASCADE"]


def test_the_application_login_removes_nothing_and_changes_no_fixed_column(
    app_login: psycopg.Connection,
) -> None:
    attempts = [
        attempt
        for table in TABLES
        for attempt in (*removals(table), *changes(app_login, table, fixed=True))
    ]
    assert {attempt: refusal(app_login, attempt) for attempt in attempts} == dict.fromkeys(
        attempts, NO_RIGHT
    )
    # Every table has them: 2 ways to remove, and 5, 10, 5, 3 and 3 columns that never change.
    assert len(attempts) == 5 * 2 + 5 + 10 + 5 + 3 + 3


def test_the_triggers_keep_the_owner_of_the_tables_back_too(
    app_login: psycopg.Connection, owner_login: psycopg.Connection
) -> None:
    attempts = [
        attempt
        for table in TABLES
        for attempt in (*removals(table), *changes(app_login, table, fixed=True))
    ]
    assert {attempt: refusal(owner_login, attempt) for attempt in attempts} == dict.fromkeys(
        attempts, APPEND_ONLY
    )


def test_a_column_that_a_later_stage_adds_is_fixed_until_its_migration_says_more(
    app_login: psycopg.Connection, owner_login: psycopg.Connection
) -> None:
    owner_login.execute("ALTER TABLE question ADD COLUMN later text DEFAULT 'a'")
    owner_login.execute("GRANT UPDATE (later) ON question TO census_app")
    assert refusal(app_login, "UPDATE question SET later = 'b'") == APPEND_ONLY


def test_a_version_moves_forwards_only(app_login: psycopg.Connection) -> None:
    number = "change_seq = nextval('form_change_seq')"
    start = "starts_at = now(), published_at = now(), published_by = 'a.b'"
    end = "withdrawn_at = now(), withdrawn_by = 'a.b'"
    in_use, tried = "WHERE version_no = 1", "WHERE version_no = 2"
    check = errors.CheckViolation.sqlstate
    attempts: dict[str, str | None] = {
        # A published version keeps its start, and is published once.
        f"SET status = 'testing', {number} {in_use}": NEVER_BACK,
        f"SET starts_at = now(), {number} {in_use}": NEVER_BACK,
        f"SET published_by = 'c.d', status = 'withdrawn', {end}, {number} {in_use}": NEVER_BACK,
        # Every change has a number of its own, above the last.
        f"SET status = 'withdrawn', {end} {in_use}": NEVER_BACK,
        f"SET status = 'withdrawn', {end}, change_seq = 0 {in_use}": NEVER_BACK,
        # Nothing is published without a start, or withdrawn by nobody.
        f"SET status = 'published', {number} {tried}": check,
        f"SET status = 'published', published_at = now(), {number} {tried}": check,
        f"SET status = 'withdrawn', {number} {tried}": check,
        f"SET status = 'withdrawn', {start}, {number} {tried}": check,
        f"SET status = 'retired', {number} {tried}": NEVER_BACK,
        # The way it may go, and no way back from its end.
        f"SET status = 'published', {start}, {number} {tried}": None,
        f"SET status = 'withdrawn', {end}, {number} {tried}": None,
        f"SET status = 'published', withdrawn_at = NULL, withdrawn_by = NULL, {number} {tried}": (
            NEVER_BACK
        ),
        f"SET withdrawn_at = now(), {number} {tried}": NEVER_BACK,
    }
    outcome = {
        attempt: refusal(app_login, f"UPDATE form_version {attempt}") for attempt in attempts
    }
    assert outcome == attempts


def test_what_is_retired_stays_retired(app_login: psycopg.Connection) -> None:
    app_login.execute("UPDATE sub_community SET retired_in_version = 2 WHERE code = 'sc02'")
    for where in ("option", "sub_community"):
        for value in ("NULL", "1"):
            attempt = (
                f"UPDATE {where} SET retired_in_version = {value}"
                " WHERE retired_in_version IS NOT NULL"
            )
            assert refusal(app_login, attempt) == NEVER_BACK, attempt


def test_a_row_fits_its_hash_and_its_number(app_login: psycopg.Connection) -> None:
    check, unique = errors.CheckViolation.sqlstate, errors.UniqueViolation.sqlstate
    version = """
        INSERT INTO form_version
            (version_no, based_on, status, definition_text, definition_hash,
             consent_notice_version, changes_core, added_question_count, loaded_by, created_seq,
             change_seq)
        VALUES ({number}, {based_on}, 'testing', '{{}}', {hash}, {notice}, false, 0, 'a.b', {seq},
                {seq})
    """
    good = {
        "number": "3", "based_on": "2", "hash": "encode(sha256('{}'), 'hex')", "notice": "1",
        "seq": "9",
    }  # fmt: skip
    wrong: list[tuple[dict[str, str], str | None]] = [
        ({"hash": "repeat('0', 64)"}, check),
        ({"based_on": "NULL"}, check),
        ({"based_on": "3"}, check),
        ({"notice": "2"}, errors.ForeignKeyViolation.sqlstate),
        ({"number": "2", "based_on": "1"}, unique),
        ({"seq": "2"}, unique),
        ({}, None),
        # The same text once more, under another number.
        ({"number": "4", "based_on": "3", "seq": "10"}, unique),
    ]
    for change, expected in wrong:
        assert refusal(app_login, version.format(**{**good, **change})) == expected, change

    second_other = """
        INSERT INTO sub_community VALUES ('other_2', 'ಇತರೆ', 'Other', 28, true, false, 1, NULL)
    """
    assert refusal(app_login, second_other) == unique
    notice = (
        "INSERT INTO consent_notice (version, text_kn, text_en, text_hash) VALUES (2, 'ಅ', 'a', {})"
    )
    wrong_hash = "encode(sha256(convert_to('ಅa', 'UTF8')), 'hex')"
    right_hash = "encode(sha256(convert_to('ಅ', 'UTF8') || '\\x0061'::bytea), 'hex')"
    assert refusal(app_login, notice.format(wrong_hash)) == check
    assert refusal(app_login, notice.format(right_hash)) is None


def test_the_application_login_cannot_set_the_change_number_back(
    app_login: psycopg.Connection,
) -> None:
    assert refusal(app_login, "SELECT setval('form_change_seq', 1)") == NO_RIGHT


def test_nobody_is_in_the_test_group_unless_somebody_says_so(
    app_login: psycopg.Connection,
) -> None:
    row = app_login.execute("""
        SELECT column_default, is_nullable FROM information_schema.columns
        WHERE table_name = 'member' AND column_name = 'form_test_group'
    """).fetchone()
    assert row == ("false", "NO")
