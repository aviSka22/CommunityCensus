"""The two hashes of an audit checkpoint. The checkpoint job and its verifier share them."""

import hashlib
import json
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import BigInteger, Row, Select, column, select, table
from sqlalchemy.orm import Session

from app.core.instants import as_utc_text

NO_HASH = "0" * 64

# Every column of the table, in this order, for as long as rows hashed this way exist. A column
# added later needs a new form of the line for the rows after it.
COLUMNS = (
    "id", "at", "actor_type", "actor_id", "actor_label", "action", "subject_type", "subject_id",
    "device_id", "request_id", "outcome", "reason_code", "detail",
)  # fmt: skip

_ID = column("id", BigInteger)
_ROWS: Select[*tuple[Any, ...]] = (
    select(*map(column, COLUMNS)).select_from(table("audit_event")).order_by(_ID)
)
_FETCHED_AT_ONCE = 2000


@dataclass(frozen=True, slots=True)
class RowsDigest:
    """A run of audit rows: where it begins and ends, how many, and their hash."""

    first_event_id: int
    last_event_id: int
    row_count: int
    rows_hash: str


def digest_rows(
    db: Session, *, after: int, up_to: int | None = None, most: int | None = None
) -> RowsDigest | None:
    """The rows with an ID above ``after``, in ID order. None when there are none."""
    wanted = _ROWS.where(after < _ID).limit(most)
    if up_to is not None:
        wanted = wanted.where(up_to >= _ID)
    with db.execute(wanted.execution_options(yield_per=_FETCHED_AT_ONCE)) as rows:
        return digest(rows)


def digest(rows: Iterable[Row[Any]]) -> RowsDigest | None:
    running = hashlib.sha256()
    first = last = count = 0
    for row in rows:
        first = first or row.id
        last = row.id
        count += 1
        running.update(_line(row).encode())
    return RowsDigest(first, last, count, running.hexdigest()) if count else None


def _line(row: Row[Any]) -> str:
    """One row as a JSON list, so that no value can run into the next, and a line feed."""
    return json.dumps([_plain(value) for value in row], separators=(",", ":")) + "\n"


def _plain(value: object) -> object:
    if isinstance(value, datetime):
        return as_utc_text(value)
    if isinstance(value, dict):
        return json.dumps(value, sort_keys=True, separators=(",", ":"))
    return value if value is None or isinstance(value, int) else str(value)


def content_hash(previous: str, rows: RowsDigest) -> str:
    """What the ledger entry of the checkpoint holds."""
    lines = (
        "audit-checkpoint-v1",
        previous,
        str(rows.first_event_id),
        str(rows.last_event_id),
        str(rows.row_count),
        rows.rows_hash,
    )
    return hashlib.sha256("\n".join(lines).encode()).hexdigest()
