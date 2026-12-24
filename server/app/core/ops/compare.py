"""What the file of a nightly copy really holds: read out of it, and computed again (S17).

A phone removes the bytes of a record on the word of the secured marker, so the marker may name
only what stands in the copy. PostgreSQL's own restore program reads the finished file to its end,
and gives the ledger and the submissions out of it. Every entry has to follow the one before it, up
to the last one that the database had, and every submission has to be the one that its entry names.
The database is asked nothing, and the private key of the copies is not needed.
"""

import hashlib
import uuid
from collections.abc import Iterable, Iterator
from datetime import datetime
from pathlib import Path
from typing import cast

from app.core.actor import ActorType
from app.core.audit.digest import NO_HASH
from app.core.ops.facts import Facts
from app.core.ops.runs import CodeError, lines_of, run_program
from app.modules.ledger import LedgerEntry

type Row = dict[str, str]
"""The columns as the file has them, by name."""

_NULL = r"\N"
_LAST_LINE = "\\.\n"
# Of each entry this much of a SHA-256 value is kept: a million entries take 16 MB.
_KEPT = 16
_NO_SUBMISSION = bytes(_KEPT)


def right_up_to(dump: Path, facts: Facts) -> int:
    """The highest ledger number up to which everything in the file is right.

    It is the highest number of the facts exactly when nothing at all is missing or changed.
    """
    # The other tables are not compared. But one that cannot be read would end a restore as well.
    run_program("pg_restore", "--file=/dev/null", str(dump))
    try:
        return compare(facts, _in_file(dump, "ledger_entry"), _in_file(dump, "submission"))
    except (KeyError, ValueError):
        # PostgreSQL could not take such a row back either, or a column that it does not have. So
        # this file is no copy.
        raise CodeError("unreadable_row") from None


def _in_file(dump: Path, table: str) -> Iterator[Row]:
    return rows_of(
        table,
        lines_of(
            *("pg_restore", "--data-only", "--schema=public", f"--table={table}"),
            *("--strict-names", "--file=-", str(dump)),
        ),
    )


def rows_of(table: str, lines: Iterator[str]) -> Iterator[Row]:
    """The rows between ``COPY public.table (columns) FROM stdin;`` and the line ``\\.``."""
    start = f"COPY public.{table} ("
    for line in lines:
        if line.startswith(start):
            columns = line[len(start) : line.index(")")].split(", ")
            break
    else:
        raise CodeError("table_not_in_file")
    for line in lines:
        if line == _LAST_LINE:
            break
        yield dict(zip(columns, line.removesuffix("\n").split("\t"), strict=True))
    else:
        raise CodeError("file_ends_early")
    # To the end, because only then the program says whether it could read all of the file.
    for _ in lines:
        pass


def compare(facts: Facts, entries: Iterable[Row], submissions: Iterable[Row]) -> int:
    """The rows come in the order in which they stand in the file, which is no order at all."""
    comparison = _Comparison(facts.highest_ledger_no)
    comparison.read_entries(entries, facts.highest_entry_hash)
    comparison.read_submissions(submissions)
    return comparison.right_up_to


class _Comparison:
    def __init__(self, highest_no: int) -> None:
        self._highest = highest_no
        self.right_up_to = highest_no
        # What the submission of each number has to be.
        self._submissions = bytearray(_KEPT * (highest_no + 1))

    def read_entries(self, rows: Iterable[Row], highest_hash: str) -> None:
        # Every hash is told twice, by its own entry and by the next one. The first telling waits
        # here for the second. Neighbours stand close together, so only a few wait at a time.
        waiting = {0: NO_HASH}

        def tell(ledger_no: int, entry_hash: str) -> None:
            told_before = waiting.pop(ledger_no, None)
            if told_before is None:
                waiting[ledger_no] = entry_hash
            elif told_before != entry_hash:
                self._wrong(ledger_no)

        for row in rows:
            entry = _entry(row)
            tell(entry.ledger_no - 1, entry.previous_hash)
            tell(entry.ledger_no, row["entry_hash"])
            if entry.entry_hash() != row["entry_hash"] or not self._known(entry.ledger_no):
                self._wrong(entry.ledger_no)
            elif entry.event_type == "submission.received":
                self._submissions[_slot(entry.ledger_no)] = _short(
                    row["subject_id"], entry.content_hash
                )
        tell(self._highest, highest_hash)
        if waiting:
            # The last entry that both sides told is right, and the one after it is not there.
            self._wrong(min(waiting) + 1)

    def read_submissions(self, rows: Iterable[Row]) -> None:
        for row in rows:
            ledger_no = int(row["ledger_no"])
            if not self._known(ledger_no):
                self._wrong(ledger_no)
                continue
            slot = _slot(ledger_no)
            if self._submissions[slot] != _short(
                row["record_id"], row["payload_hash"]
            ) or not _has_its_bytes(row):
                self._wrong(ledger_no)
            self._submissions[slot] = _NO_SUBMISSION
        # What is still there is an entry without its submission.
        missing = self._submissions.lstrip(b"\0")
        if missing:
            self._wrong((len(self._submissions) - len(missing)) // _KEPT)

    def _known(self, ledger_no: int) -> bool:
        return 1 <= ledger_no <= self._highest

    def _wrong(self, ledger_no: int) -> None:
        # A number that the database did not have yet makes the last one doubtful.
        self.right_up_to = min(self.right_up_to, ledger_no - 1, self._highest - 1)


def _slot(ledger_no: int) -> slice:
    return slice(_KEPT * ledger_no, _KEPT * (ledger_no + 1))


def _short(record_id: str, content_hash: str) -> bytes:
    return hashlib.sha256(f"{record_id}\n{content_hash}".encode()).digest()[:_KEPT]


def _has_its_bytes(row: Row) -> bool:
    if row["erased"] == "t":
        return True
    payload = bytes.fromhex(row["payload"].removeprefix(r"\\x"))
    return hashlib.sha256(payload).hexdigest() == row["payload_hash"]


def _entry(row: Row) -> LedgerEntry:
    return LedgerEntry(
        ledger_no=int(row["ledger_no"]),
        epoch=int(row["epoch"]),
        event_type=row["event_type"],
        subject_id=_id(row["subject_id"]),
        content_hash=row["content_hash"],
        previous_hash=row["previous_hash"],
        actor_type=cast("ActorType", row["actor_type"]),
        actor_id=_id(row["actor_id"]),
        at=datetime.fromisoformat(row["at"]),
    )


def _id(value: str) -> uuid.UUID | None:
    return None if value == _NULL else uuid.UUID(value)
