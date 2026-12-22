"""What a copy must hold, read from the database it is made of and again from the restored one."""

from collections.abc import Mapping
from dataclasses import dataclass
from typing import LiteralString

import psycopg
from psycopg import sql
from psycopg.rows import scalar_row

from app.core.audit.digest import NO_HASH

# A copy leaves out what a host installed for itself, and nothing else: that belongs to other
# roles than ours. Asked and not written down, so no schema of a later stage is ever forgotten.
_FOREIGN_SCHEMAS = """
    SELECT nspname FROM pg_namespace
    WHERE nspowner::regrole::text !~ '^census_'
      AND nspname !~ '^pg_' AND nspname <> 'information_schema'
    ORDER BY 1
"""
_TABLES = """
    SELECT c.oid::regclass::text, n.nspname, c.relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspowner::regrole::text ~ '^census_' AND c.relkind = 'r'
      AND NOT EXISTS (SELECT FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
    ORDER BY 1
"""


@dataclass(frozen=True, slots=True)
class Facts:
    """Counts, hashes and versions only."""

    ledger_epoch: int
    highest_ledger_no: int
    highest_entry_hash: str
    row_counts: Mapping[str, int]
    households_by_status: Mapping[str, int]
    schema_revision: str
    postgres_version: str
    postgis_version: str


def foreign_schemas(connection: psycopg.Connection) -> list[str]:
    return [str(name) for (name,) in connection.execute(_FOREIGN_SCHEMAS).fetchall()]


def read_facts(connection: psycopg.Connection) -> Facts:
    """In the transaction that the connection is in, so that every value is of one moment."""

    def one[T](kind: type[T], query: LiteralString) -> T:
        found = connection.cursor(row_factory=scalar_row).execute(query).fetchone()
        return kind(found)  # type: ignore[call-arg]

    highest = connection.execute(
        "SELECT ledger_no, entry_hash FROM ledger_entry ORDER BY ledger_no DESC LIMIT 1"
    ).fetchone() or (0, NO_HASH)
    counts = {}
    for told, schema, table in connection.execute(_TABLES).fetchall():
        count = sql.SQL(" ").join([sql.SQL("SELECT count(*) FROM"), sql.Identifier(schema, table)])
        ((counts[told],),) = connection.execute(count).fetchall()
    return Facts(
        ledger_epoch=one(int, "SELECT epoch FROM ledger_head"),
        highest_ledger_no=highest[0],
        highest_entry_hash=highest[1],
        row_counts=counts,
        households_by_status=dict(
            connection.execute(
                "SELECT status, count(*) FROM household GROUP BY status ORDER BY status"
            ).fetchall()
        ),
        schema_revision=one(str, "SELECT version_num FROM alembic_version"),
        postgres_version=one(str, "SELECT current_setting('server_version')"),
        postgis_version=one(str, "SELECT extversion FROM pg_extension WHERE extname = 'postgis'"),
    )
