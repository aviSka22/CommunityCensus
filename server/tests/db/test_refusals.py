"""The database itself refuses to lose or change what was stored."""

import uuid

import psycopg
import pytest
from psycopg import errors, sql
from sqlalchemy import Engine, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from tools.synthetic.members import add_member
from tools.synthetic.submissions import SUBMISSION, append_submissions

from app.core import audit
from app.core.actor import SYSTEM, acting_as
from app.core.db import transaction
from app.worker.jobs.audit_checkpoint import write_checkpoint
from tests.db.conftest import Logins

APPEND_ONLY = (
    "submission", "ledger_entry", "audit_event", "audit_checkpoint", "backup_run", "receipt_log",
    "household_version", "person_version", "already_counted_check", "phone_event",
    "secured_marker", "resend_instruction", "reconciliation_run", "household_release",
)  # fmt: skip
MAY_UPDATE = {
    "ledger_head", "household", "person", "member", "device", "session", "idempotency_key",
    "config", "job", "job_schedule", "device_report",
}  # fmt: skip
# Of these rows only the columns named here ever change.
MAY_UPDATE_SOME_COLUMNS = {
    "otp_code": {"state", "tries_used", "verify_key"},
    "form_version": {
        "status", "starts_at", "published_at", "published_by", "withdrawn_at", "withdrawn_by",
        "change_seq",
    },
    "question": {"register_column", "label_kn", "label_en", "updated_in_version"},
    "option": {"label_kn", "label_en", "retired_in_version", "placeholder"},
    "sub_community": {"name_kn", "name_en", "position", "placeholder", "retired_in_version"},
    "consent_notice": {"kn_reviewed", "legal_reviewed"},
    "area": {
        "name_kn", "name_en", "key_kn", "key_en", "kn_review", "source_code", "status",
        "retired_at", "changed_in",
    },
    "area_alias": {"status", "changed_in"},
    "location_rule": {"status"},
    "step_up_challenge": {"used_at", "result"},
}  # fmt: skip
TABLES = sorted({*APPEND_ONLY, *MAY_UPDATE, *MAY_UPDATE_SOME_COLUMNS})
A_COLUMN = {
    "submission": "payload",
    "ledger_entry": "content_hash",
    "audit_event": "action",
    "audit_checkpoint": "rows_hash",
    "backup_run": "result",
    "receipt_log": "signature",
    "household_version": "data",
    "person_version": "data",
    "already_counted_check": "counted",
    "phone_event": "detail",
    "secured_marker": "signature",
    "resend_instruction": "floor",
    "reconciliation_run": "result",
    "household_release": "reason_code",
}
APPEND_ONLY_REFUSED = "CC001"
LEDGER_HEAD_REFUSED = "CC002"
ERASURE_NOT_AVAILABLE = "CC003"


# What the sync route would have written for the first submission: its receipt, and a household
# and a person with one version each.
_RECEIPT_AND_HISTORY = text("""
    WITH sent AS (
        SELECT s.*, e.epoch FROM submission s JOIN ledger_entry e USING (ledger_no)
        WHERE ledger_no = 1
    ), receipt AS (
        INSERT INTO receipt_log
            (record_id, rev, payload_hash, ledger_no, ledger_epoch, server_time, key_id,
             signature, answer, member_id, device_id)
        SELECT record_id, rev, payload_hash, ledger_no, epoch, received_at, repeat('0', 16),
               'none', 'received', member_id, device_id
        FROM sent
    ), house AS (
        INSERT INTO household
            (id, status, version, collected_by, device_id, received_at, ledger_no)
        SELECT record_id, 'active', 1, member_id, device_id, received_at, ledger_no FROM sent
    ), house_version AS (
        INSERT INTO household_version
        SELECT record_id, 1, ledger_no, 'submission.received', received_at,
               '{"head_name": "Synthetika", "reference": "2222-0001", "at_home": null}'
        FROM sent
    ), man AS (
        INSERT INTO person (id, household_id, position, status, version)
        SELECT record_id, record_id, 1, 'active', 1 FROM sent
    )
    INSERT INTO person_version
    SELECT record_id, 1, record_id, ledger_no, 'submission.received', received_at,
           '{"name": "Synthetika", "position": 1}'
    FROM sent
""")

_CHECK_INS_AND_RELEASES = text("""
    WITH sent AS (
        SELECT record_id, member_id, device_id, ledger_no FROM submission WHERE ledger_no = 1
    ), told AS (
        INSERT INTO phone_event (id, member_id, device_id, received_at, kind, detail)
        SELECT record_id, member_id, device_id, now(), 'failed_receipts', '{"count": 1}' FROM sent
    ), secured AS (
        INSERT INTO secured_marker
            (ledger_epoch, secured_up_to, source, published_at, key_id, signature)
        VALUES (1, 1, 'standin', now(), repeat('0', 16), 'none')
    ), restored AS (
        INSERT INTO resend_instruction
            (ledger_epoch, floor, issued_at, reason_code, key_id, signature)
        VALUES (2, 1, now(), 'restore', repeat('0', 16), 'none')
    ), compared AS (
        INSERT INTO reconciliation_run (started_at, finished_at, result, ledger_epoch, head_no)
        VALUES (now(), now(), 'failed', 1, 1)
    )
    INSERT INTO household_release (id, household_id, reason_code, released_at, ledger_no)
    SELECT record_id, record_id, 'signed_in_again', now(), ledger_no FROM sent
""")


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
        db.execute(_RECEIPT_AND_HISTORY)
        db.execute(
            text("""
                INSERT INTO already_counted_check
                SELECT gen_random_uuid(), member_id, id, now(), repeat('0', 64), false FROM device
            """)
        )
        db.execute(_CHECK_INS_AND_RELEASES)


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
    assert len(TABLES) == 35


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


@pytest.mark.parametrize("table", sorted(MAY_UPDATE_SOME_COLUMNS))
def test_only_some_columns_of_these_ever_change(two_logins: Logins, table: str) -> None:
    names = two_logins.admin.execute(
        """
        SELECT column_name::text,
               has_column_privilege('census_app', table_name::text, column_name, 'UPDATE')
        FROM information_schema.columns WHERE table_name = %s
        """,
        (table,),
    ).fetchall()
    may_change = {name for name, may in names if may}
    assert may_change == MAY_UPDATE_SOME_COLUMNS[table]


def test_only_the_server_itself_reads_what_the_phones_confirm_with(two_logins: Logins) -> None:
    """Whoever reads the secret of a phone can confirm in the name of its member (S19). A login that
    comes later, such as the two of the desk (S58), gets its rights one by one.
    """
    readers = two_logins.admin.execute("""
        SELECT rolname::text FROM pg_roles
        WHERE rolname ~ '^census_'
          AND (has_column_privilege(oid, 'device', 'step_up_secret', 'SELECT')
               OR has_any_column_privilege(oid, 'step_up_challenge', 'SELECT'))
        ORDER BY rolname
    """).fetchall()
    assert readers == [("census_app",), ("census_release",)]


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
        " received_at, ledger_no, auth_mode)"
        " VALUES (%s, 1, %s, encode(sha256(%s), 'hex'), %s, %s, now(), 1, 'session')"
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
        f"{right_change}, auth_mode = 'credential'",
        f"{right_change}, arrival_hold_reason = 'member_inactive'",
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


@pytest.mark.usefixtures("stored")
@pytest.mark.parametrize(
    ("table", "blanked"), [("household_version", "head_name"), ("person_version", "name")]
)
def test_only_the_erasure_role_may_blank_values_of_a_version(
    two_logins: Logins, table: str, blanked: str
) -> None:
    """The right is granted here on purpose, to test the trigger's one exception."""
    two_logins.release.execute(
        sql.SQL("GRANT SELECT, UPDATE ON {} TO census_erasure, census_app").format(
            sql.Identifier(table)
        )
    )
    blanking = f"data = data || '{{\"{blanked}\": null}}'"
    assert refusal(two_logins.app, f"UPDATE {table} SET {blanking}") == APPEND_ONLY_REFUSED
    two_logins.admin.execute("SET ROLE census_erasure")
    wrong_changes = (
        f'data = data || \'{{"{blanked}": "Another"}}\'',
        f'data = data || \'{{"{blanked}": ""}}\'',
        f"data = data - '{blanked}'",
        "data = data || '{\"added\": null}'",
        "data = '{}'",
        f"{blanking}, version = version + 1",
        f"{blanking}, at = now()",
        f"{blanking}, ledger_no = ledger_no + 1",
    )
    outcome = {
        change: refusal(two_logins.admin, f"UPDATE {table} SET {change}")
        for change in wrong_changes
    }
    assert outcome == dict.fromkeys(wrong_changes, APPEND_ONLY_REFUSED)
    assert refusal(two_logins.admin, f"UPDATE {table} SET {blanking}") is None
    back = f'data = data || \'{{"{blanked}": "Synthetika"}}\''
    assert refusal(two_logins.admin, f"UPDATE {table} SET {back}") == APPEND_ONLY_REFUSED


def test_a_new_submission_says_how_it_came(engine: Engine) -> None:
    without = text(str(SUBMISSION).replace("'session'", "NULL"))
    with pytest.raises(IntegrityError, match="submission_says_how_it_came"):
        append_submissions(engine, seed=1, count=1, statement=without)
