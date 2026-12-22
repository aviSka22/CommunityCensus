"""Compare docs/data-dictionary.md with the schema that the migrations make."""

import re
from dataclasses import dataclass
from pathlib import Path

import psycopg

DOCUMENT = Path(__file__).resolve().parents[2] / "docs" / "data-dictionary.md"

_TABLE = re.compile(r"### `(\w+)`")
_RIGHTS = re.compile(r"Rights: (.+)")
_COLUMN = re.compile(r"\| `(\w+)` \| ([^|]+) \| (yes|no) \|.*\|")

# Tables that an extension brought are not ours, and Alembic keeps its own.
_COLUMNS = """
    SELECT c.relname, a.attname, format_type(a.atttypid, a.atttypmod), NOT a.attnotnull
    FROM pg_class c
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
      AND c.relname <> 'alembic_version'
      AND NOT EXISTS (SELECT FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
    ORDER BY c.relname, a.attnum
"""
_HELD = """
    SELECT string_agg(r, ', ' ORDER BY o)
    FROM unnest(ARRAY[
        'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'
    ]) WITH ORDINALITY AS x(r, o)
    WHERE has_table_privilege('census_app', 'public.' || quote_ident(%s), r)
"""


@dataclass(slots=True)
class Table:
    """What both sides say about a table: its rights, and each column's type and emptiness."""

    rights: str
    columns: dict[str, tuple[str, bool]]


def described(document: str) -> dict[str, Table]:
    """The tables of the document. A heading of another level ends a table."""
    tables: dict[str, Table] = {}
    current: Table | None = None
    for line in document.splitlines():
        if line.startswith("#"):
            heading = _TABLE.fullmatch(line)
            current = Table("", {}) if heading else None
            if heading and current:
                if heading[1] in tables:
                    raise ValueError(f"{heading[1]} is described twice")
                tables[heading[1]] = current
        elif current is not None:
            if rights := _RIGHTS.fullmatch(line):
                current.rights = rights[1]
            elif column := _COLUMN.fullmatch(line):
                current.columns[column[1]] = (column[2], column[3] == "yes")
    return tables


def built(address: str) -> dict[str, Table]:
    """The tables of a migrated database."""
    tables: dict[str, Table] = {}
    with psycopg.connect(address) as connection:
        for table, column, kind, may_be_empty in connection.execute(_COLUMNS).fetchall():
            tables.setdefault(table, Table("", {})).columns[column] = (kind, may_be_empty)
        for name, table in tables.items():
            row = connection.execute(_HELD, (name,)).fetchone()
            table.rights = (row and row[0]) or ""
    return tables


def differences(document: dict[str, Table], schema: dict[str, Table]) -> list[str]:
    """One sentence for each point where the document is wrong."""
    missing, stray = schema.keys() - document.keys(), document.keys() - schema.keys()
    found = [f"{name} is not described" for name in sorted(missing)]
    found += [f"{name} is described and does not exist" for name in sorted(stray)]
    for name in sorted(document.keys() & schema.keys()):
        said, real = document[name], schema[name]
        if said.rights != real.rights:
            found.append(f"{name}: the rights are {real.rights}, not {said.rights or 'given'}")
        for column in (*real.columns, *(said.columns.keys() - real.columns.keys())):
            if column not in said.columns:
                found.append(f"{name}.{column} is not described")
            elif column not in real.columns:
                found.append(f"{name}.{column} is described and does not exist")
            elif said.columns[column] != real.columns[column]:
                kind, may_be_empty = real.columns[column]
                found.append(f"{name}.{column} is {kind}, empty: {'yes' if may_be_empty else 'no'}")
    return found
