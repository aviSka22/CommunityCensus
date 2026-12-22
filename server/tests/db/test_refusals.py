"""The database itself refuses to lose or change what was stored."""

import uuid

import psycopg
import pytest
from psycopg import errors, sql
from sqlalchemy import Engine, text
from sqlalchemy.orm import Session
from tools.synthetic.members import add_member
from tools.synthetic.submissions import append_submissions

from app.core import audit
from app.core.actor import SYSTEM, acting_as
from app.core.db import transaction
from app.worker.jobs.audit_checkpoint import write_checkpoint
from tests.db.conftest import Logins

APPEND_ONLY = ("submission", "ledger_entry", "audit_event", "audit_checkpoint", "backup_run")
MAY_UPDATE = {
    "ledger_head", "household", "person", "member", "device", "session", "idempotency_key",
    "config", "job", "job_schedule",
}  # fmt: skip
# Only the state of a code, its tries and the key that used it ever change.
MAY_UPDATE_SOME_COLUMNS = {"otp_code"}
TABLES = sorted({*APPEND_ONLY, *MAY_UPDATE, *MAY_UPDATE_SOME_COLUMNS})
A_COLUMN = {
    "submission": "payload",
    "ledger_entry": "content_hash",
    "audit_event": "action",
    "audit_checkpoint": "rows_hash",
    "backup_run": "result",
}
APPEND_ONLY_REFUSED = "CC001"
LEDGER_HEAD_REFUSED = "CC002"
ERASURE_NOT_AVAILABLE = "CC003"


@pytest.fixture
def stored(engine: Engine) -> None:
    """At least one row in each append-only table."""
    append_submissions(engine, seed=1, count=3)
    with acting_as(SYSTEM), transaction(engine) as db:
        audit.write(db, "retention.pruned", detail={"job": 1})
    with transaction(engine) as db:
        assert write_checkpoint(db) == 1
        db.execute(
            text("""
                INSERT INTO backup_run (id, kind, environment, started_at, finished_at, result)
                VALUES (gen_random_uuid(), 'nightly_copy', 'test', now(), now(), 'failed')
            """)
        )


def refusal(connection: psycopg.Connection, statement: str) -> str | None:
    """The database's error code, or None when it did what it was told."""
    try:
        connection.execute(sql.SQL(statement))
    except psycopg.Error as error:
        return error.sqlstate
    return None


def changes_of(table: str) -> list[str]:
    column = A_COLUMN[table]
    return [
        f"UPDATE {table} SET {column} = {column}",
        f"DELETE FROM {table}",
        f"TRUNCATE {table} CASCADE",
    ]


def test_every_table_is_listed_here(two_logins: Logins) -> None:
    found = two_logins.admin.execute("""
        SELECT c.relname FROM pg_class c
        WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
          AND NOT EXISTS (SELECT FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
        ORDER BY 1
    """).fetchall()
    assert [name for (name,) in found] == sorted([*TABLES, "alembic_version"])
    assert len(TABLES) == 16


@pytest.mark.usefixtures("stored")
def test_the_application_login_cannot_change_or_delete(two_logins: Logins) -> None:
    attempts = [change for table in APPEND_ONLY for change in changes_of(table)]
    attempts += [f"DELETE FROM {table}" for table in TABLES]
    attempts += [f"TRUNCATE {table} CASCADE" for table in TABLES]
    attempts += [
        "CREATE TABLE stray (id integer)",
        "CREATE TEMPORARY TABLE stray (id integer)",
        "ALTER TABLE submission ADD COLUMN stray text",
        "DROP TABLE submission",
        "ALTER TABLE submission DISABLE TRIGGER ALL",
        "SET session_replication_role = replica",
        "SET ROLE census_release",
        "SET ROLE census_erasure",
        "SET ROLE census_retention",
        "UPDATE alembic_version SET version_num = version_num",
        "INSERT INTO alembic_version VALUES ('9999')",
    ]
    outcome = {attempt: refusal(two_logins.app, attempt) for attempt in attempts}
    assert outcome == dict.fromkeys(attempts, errors.InsufficientPrivilege.sqlstate)


@pytest.mark.usefixtures("stored")
def test_the_triggers_refuse_the_release_login_too(two_logins: Logins) -> None:
    attempts = [change for table in APPEND_ONLY for change in changes_of(table)]
    outcome = {attempt: refusal(two_logins.release, attempt) for attempt in attempts}
    assert outcome == dict.fromkeys(attempts, APPEND_ONLY_REFUSED)


@pytest.mark.usefixtures("stored")
def test_the_triggers_alone_are_enough(two_logins: Logins) -> None:
    for table in APPEND_ONLY:
        two_logins.release.execute(
            sql.SQL("GRANT UPDATE, DELETE, TRUNCATE ON {} TO census_app").format(
                sql.Identifier(table)
            )
        )
    attempts = [f"UPDATE {table} SET {column} = {column}" for table, column in A_COLUMN.items()]
    attempts += [f"DELETE FROM {table}" for table in APPEND_ONLY]
    outcome = {attempt: refusal(two_logins.app, attempt) for attempt in attempts}
    assert outcome == dict.fromkeys(attempts, APPEND_ONLY_REFUSED)


def test_the_application_login_holds_exactly_these_rights(two_logins: Logins) -> None:
    rights = ("SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER")
    for table in TABLES:
        row = two_logins.app.execute(
            "SELECT array_agg(has_table_privilege(%s, r) ORDER BY o) FROM unnest(%s::text[])"
            " WITH ORDINALITY AS x(r, o)",
            (table, list(rights)),
        ).fetchone()
        assert row is not None
        held = {right for right, has in zip(rights, row[0], strict=True) if has}
        expected = {"SELECT", "INSERT"} | ({"UPDATE"} if table in MAY_UPDATE else set())
        assert held == expected, table


def test_only_three_columns_of_a_one_time_code_ever_change(two_logins: Logins) -> None:
    names = two_logins.admin.execute("""
        SELECT column_name::text,
               has_column_privilege('census_app', 'otp_code', column_name, 'UPDATE')
        FROM information_schema.columns WHERE table_name = 'otp_code'
    """).fetchall()
    assert {name for name, may_change in names if may_change} == {
        "state", "tries_used", "verify_key",
    }  # fmt: skip


def test_a_later_table_gives_only_reading_and_adding(two_logins: Logins) -> None:
    two_logins.release.execute("CREATE TABLE later (id integer)")
    attempts = {
        "INSERT INTO later VALUES (1)": None,
        "SELECT id FROM later": None,
        "UPDATE later SET id = 2": errors.InsufficientPrivilege.sqlstate,
        "DELETE FROM later": errors.InsufficientPrivilege.sqlstate,
        "TRUNCATE later": errors.InsufficientPrivilege.sqlstate,
    }
    assert {attempt: refusal(two_logins.app, attempt) for attempt in attempts} == attempts


def test_the_ledger_head_only_moves_on_by_one(two_logins: Logins) -> None:
    attempts = {
        "INSERT INTO ledger_head VALUES (1, 1, 0, repeat('0', 64))": APPEND_ONLY_REFUSED,
        "INSERT INTO ledger_head VALUES (2, 1, 0, repeat('0', 64))": APPEND_ONLY_REFUSED,
        "DELETE FROM ledger_head": APPEND_ONLY_REFUSED,
        "UPDATE ledger_head SET last_no = last_no + 2": LEDGER_HEAD_REFUSED,
        "UPDATE ledger_head SET last_no = last_no": LEDGER_HEAD_REFUSED,
        "UPDATE ledger_head SET last_no = last_no - 1": LEDGER_HEAD_REFUSED,
        "UPDATE ledger_head SET last_no = last_no + 1, epoch = epoch - 1": LEDGER_HEAD_REFUSED,
        "UPDATE ledger_head SET last_no = last_no + 1, epoch = epoch + 1": None,
    }
    assert {attempt: refusal(two_logins.release, attempt) for attempt in attempts} == attempts


def test_a_submission_must_match_its_hash(two_logins: Logins, engine: Engine) -> None:
    member = uuid.uuid4()
    with Session(engine) as db, db.begin():
        add_member(db, member, phone=member)
    two_logins.app.execute(
        "INSERT INTO ledger_entry VALUES (1, 1, 'submission.received', %s, repeat('a', 64),"
        " repeat('0', 64), repeat('b', 64), 'member', %s, now())",
        (member, member),
    )
    add = (
        "INSERT INTO submission (record_id, rev, payload, payload_hash, device_id, member_id,"
        " received_at, ledger_no) VALUES (%s, 1, %s, encode(sha256(%s), 'hex'), %s, %s, now(), 1)"
    )
    with pytest.raises(errors.CheckViolation, match="submission_bytes_match_hash"):
        two_logins.app.execute(add, (member, b"kept", b"sent", member, member))
    two_logins.app.execute(add, (member, b"sent", b"sent", member, member))


@pytest.mark.usefixtures("stored")
def test_erasure_is_not_available_yet(two_logins: Logins) -> None:
    with pytest.raises(psycopg.Error, match="erasure_not_available") as refused:
        two_logins.app.execute("SELECT erase_household(gen_random_uuid())")
    assert refused.value.sqlstate == ERASURE_NOT_AVAILABLE
    row = two_logins.admin.execute("""
        SELECT pg_get_userbyid(proowner), prosecdef FROM pg_proc WHERE proname = 'erase_household'
    """).fetchone()
    assert row == ("census_erasure", True)


@pytest.mark.usefixtures("stored")
def test_only_the_erasure_role_may_blank_bytes_and_nothing_else(two_logins: Logins) -> None:
    """The right is granted here on purpose, to test the trigger's one exception."""
    right_change = (
        "payload = 'erased', erased = true, erased_at = now(),"
        " erasure_request_id = gen_random_uuid()"
    )
    one = "WHERE ledger_no = 1"
    two_logins.release.execute("GRANT SELECT, UPDATE ON submission TO census_erasure, census_app")
    assert (
        refusal(two_logins.app, f"UPDATE submission SET {right_change} {one}")
        == APPEND_ONLY_REFUSED
    )
    two_logins.admin.execute("SET ROLE census_erasure")
    wrong_changes = (
        "payload = 'erased'",
        "erased = true, erased_at = now(), erasure_request_id = gen_random_uuid()",
        "payload = 'erased', erased = true, erased_at = now()",
        f"{right_change}, payload_hash = repeat('0', 64)",
        f"{right_change}, received_at = now()",
        f"{right_change}, member_id = member_id, rev = rev + 1",
    )
    for change in wrong_changes:
        assert (
            refusal(two_logins.admin, f"UPDATE submission SET {change} {one}")
            == APPEND_ONLY_REFUSED
        ), change
    assert refusal(two_logins.admin, f"UPDATE submission SET {right_change} {one}") is None
    back = "payload = 'x', erased = false, erased_at = NULL, erasure_request_id = NULL"
    for change in (back, right_change):
        assert (
            refusal(two_logins.admin, f"UPDATE submission SET {change} {one}")
            == APPEND_ONLY_REFUSED
        ), change
