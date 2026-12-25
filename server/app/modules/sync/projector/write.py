"""The only code that writes ``household``, ``person`` and their versions."""

import json
from collections.abc import Sequence
from dataclasses import fields

import psycopg
from psycopg import sql
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.modules.ledger import LedgerEntry
from app.modules.sync.format1 import UnreadableRecord
from app.modules.sync.projector.rows import RECEIVED, HouseholdRow, PersonRow, Projection, as_data


def _columns(row: type[HouseholdRow | PersonRow]) -> sql.Composed:
    return sql.SQL(", ").join(sql.Identifier(column.name) for column in fields(row))


# One statement, because the ledger is locked meanwhile. PostgreSQL makes each row from the JSON
# that its version keeps, so the two cannot differ. The columns are named: while a release goes out,
# the table may already have one that this code does not know.
_WRITE = text(
    sql.SQL("""
        WITH the_household AS (
            INSERT INTO household ({household})
            SELECT {household}
            FROM jsonb_populate_record(CAST(NULL AS household), CAST(:household AS jsonb))
        ), its_people AS (
            INSERT INTO person ({person})
            SELECT {person}
            FROM jsonb_populate_recordset(CAST(NULL AS person), CAST(:persons AS jsonb))
        ), its_version AS (
            INSERT INTO household_version (household_id, version, ledger_no, event_type, at, data)
            VALUES
                (:household_id, :version, :ledger_no, :event_type, :at, CAST(:household AS jsonb))
        )
        INSERT INTO person_version
            (person_id, version, household_id, ledger_no, event_type, at, data)
        SELECT CAST(one ->> 'id' AS uuid), CAST(one ->> 'version' AS integer),
            :household_id, :ledger_no, :event_type, :at, one
        FROM jsonb_array_elements(CAST(:persons AS jsonb)) AS one
    """)
    .format(household=_columns(HouseholdRow), person=_columns(PersonRow))
    .as_string()
)

# The columns that a release changes stand here twice, in the row and in the data of its version.
_LET_IN = text("""
    WITH event AS (
        SELECT * FROM unnest(
            CAST(:household_ids AS uuid[]), CAST(:ledger_nos AS bigint[]),
            CAST(:times AS timestamptz[])
        ) AS event (household_id, ledger_no, at)
    ), changed AS (
        UPDATE household
        SET status = 'active', hold_reason = NULL, version = household.version + 1,
            ledger_no = event.ledger_no
        FROM event WHERE household.id = event.household_id
        RETURNING household.id, household.version, event.ledger_no, event.at
    )
    INSERT INTO household_version (household_id, version, ledger_no, event_type, at, data)
    SELECT changed.id, changed.version, changed.ledger_no, :event_type, changed.at,
        earlier.data || jsonb_build_object(
            'status', 'active', 'hold_reason', NULL, 'version', changed.version,
            'ledger_no', changed.ledger_no)
    FROM changed JOIN household_version AS earlier
        ON earlier.household_id = changed.id AND earlier.version = changed.version - 1
    RETURNING household_id
""")

# The classes of SQLSTATE in which the database refuses a value: its form, a constraint, a limit.
_REFUSED = ("22", "23", "54")


def write(connection: Session, projection: Projection) -> None:
    """Add the rows and a version of each. The entry of their ledger number must stand already.

    A value that the database refuses raises ``UnreadableRecord``: go back to the savepoint. Any
    other error is the server's trouble, not the record's, and comes through as it is.
    """
    household = projection.household
    try:
        connection.execute(
            _WRITE,
            {
                "household": _json(as_data(household)),
                "persons": _json([as_data(person) for person in projection.persons]),
                "household_id": household.id,
                "version": household.version,
                "ledger_no": household.ledger_no,
                "event_type": RECEIVED,
                "at": household.received_at,
            },
        )
    except DBAPIError as error:
        cause = error.orig
        if isinstance(cause, psycopg.Error) and (cause.sqlstate or "").startswith(_REFUSED):
            # Not chained: the database's own words hold the value.
            raise UnreadableRecord("refused_by_database") from None
        raise


def let_in(connection: Session, entries: Sequence[LedgerEntry]) -> None:
    """Make each household active that one of these ledger entries names, with a new version.

    The caller has locked the rows and knows that they are held.
    """
    done = connection.execute(
        _LET_IN,
        {
            "household_ids": [entry.subject_id for entry in entries],
            "ledger_nos": [entry.ledger_no for entry in entries],
            "times": [entry.at for entry in entries],
            "event_type": entries[0].event_type,
        },
    ).all()
    if len(done) != len(entries):
        raise RuntimeError("a household to be released has no history")


def _json(value: object) -> str:
    return json.dumps(value, ensure_ascii=False)
