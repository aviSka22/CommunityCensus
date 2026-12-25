"""A copy proves itself: what is missing or changed in its file is found, at its number.

The file is made up here, in the words of ``pg_restore``. ``tests/recovery`` reads real copies.
"""

import hashlib
import os
import random
import stat
import uuid
from collections.abc import Callable
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from app.core.audit.digest import NO_HASH
from app.core.ops.compare import Row, compare, right_up_to
from app.core.ops.facts import Facts
from app.core.ops.runs import CodeError
from app.modules.ledger import LedgerEntry

START = datetime(2026, 1, 1, tzinfo=UTC)
HIGHEST = 12
# Two numbers that are no household, one of them after a restore.
CHECKPOINTS = (5, 9)


class Copy:
    """The two tables of a copy with twelve entries, ten of them households."""

    def __init__(self) -> None:
        self.entries: list[Row] = []
        self.submissions: list[Row] = []
        self._previous = NO_HASH
        for ledger_no in range(1, HIGHEST + 1):
            self.add(ledger_no)
        self.facts = facts_of(HIGHEST, self._previous)

    def add(self, ledger_no: int) -> None:
        payload = f'{{"household":{ledger_no}}}'.encode()
        checkpoint = ledger_no in CHECKPOINTS
        entry = LedgerEntry(
            ledger_no=ledger_no,
            epoch=1 if ledger_no < CHECKPOINTS[1] else 2,
            event_type="audit.checkpoint" if checkpoint else "submission.received",
            subject_id=None if checkpoint else uuid.UUID(int=ledger_no),
            content_hash=hashlib.sha256(payload).hexdigest(),
            previous_hash=self._previous,
            actor_type="system" if checkpoint else "member",
            actor_id=None if checkpoint else uuid.UUID(int=1000),
            at=START + timedelta(milliseconds=ledger_no * 100),
        )
        self.entries.append(entry_row(entry))
        self._previous = entry.entry_hash()
        if not checkpoint:
            self.submissions.append(
                {
                    "id": str(uuid.uuid4()),
                    "record_id": str(entry.subject_id),
                    "payload": rf"\\x{payload.hex()}",
                    "payload_hash": entry.content_hash,
                    "ledger_no": str(ledger_no),
                    "erased": "f",
                }
            )

    def entry(self, ledger_no: int) -> Row:
        return next(row for row in self.entries if row["ledger_no"] == str(ledger_no))

    def submission(self, ledger_no: int) -> Row:
        return next(row for row in self.submissions if row["ledger_no"] == str(ledger_no))

    def right_up_to(self) -> int:
        return compare(self.facts, self.entries, self.submissions)


def entry_row(entry: LedgerEntry, entry_hash: str | None = None) -> Row:
    def told(value: object) -> str:
        return r"\N" if value is None else str(value)

    return {
        **{name: told(getattr(entry, name)) for name in LedgerEntry.__slots__},
        # As PostgreSQL writes it: no zeros at the end, and whole hours without their minutes.
        "at": entry.at.strftime("%Y-%m-%d %H:%M:%S.%f").rstrip("0").rstrip(".") + "+00",
        "entry_hash": entry_hash or entry.entry_hash(),
    }


def facts_of(highest_no: int, highest_hash: str) -> Facts:
    return Facts(1, highest_no, highest_hash, {}, {}, "", "", "")


@pytest.fixture
def copy() -> Copy:
    return Copy()


def test_a_whole_copy_is_right_up_to_its_last_number(copy: Copy) -> None:
    assert copy.right_up_to() == HIGHEST
    # The order of the rows in a file says nothing.
    random.Random(1).shuffle(copy.entries)  # noqa: S311
    random.Random(2).shuffle(copy.submissions)  # noqa: S311
    assert copy.right_up_to() == HIGHEST


def test_an_erased_household_is_no_loss(copy: Copy) -> None:
    copy.submission(7).update(erased="t", payload=r"\\x657261736564")
    assert copy.right_up_to() == HIGHEST


def test_a_copy_of_an_empty_register() -> None:
    assert compare(facts_of(0, NO_HASH), [], []) == 0


def household_missing(copy: Copy) -> None:
    copy.submissions.remove(copy.submission(7))


def byte_changed(copy: Copy) -> None:
    row = copy.submission(7)
    row["payload"] = row["payload"][:-1] + "f"


def bytes_and_their_hash_changed(copy: Copy) -> None:
    changed = b'{"household":8}'
    copy.submission(7).update(
        payload=rf"\\x{changed.hex()}", payload_hash=hashlib.sha256(changed).hexdigest()
    )


def under_another_id(copy: Copy) -> None:
    copy.submission(7)["record_id"] = str(uuid.UUID(int=77))


def sent_twice(copy: Copy) -> None:
    copy.submissions.append({**copy.submission(7), "id": str(uuid.uuid4())})


def entry_missing(copy: Copy) -> None:
    copy.entries.remove(copy.entry(7))


def entry_and_household_missing(copy: Copy) -> None:
    entry_missing(copy)
    household_missing(copy)


def entry_changed(copy: Copy) -> None:
    copy.entry(7)["content_hash"] = NO_HASH


def checkpoint_changed(copy: Copy) -> None:
    """No household tells of this one. Only its own hash does."""
    copy.entry(5)["content_hash"] = NO_HASH


def another_time(copy: Copy) -> None:
    copy.entry(7)["at"] = copy.entry(8)["at"]


def entry_changed_with_its_hash(copy: Copy) -> None:
    """Whoever does this has to change every later entry too, and is found by the next one."""
    row = copy.entry(7)
    household = copy.submission(7)
    payload = b'{"household":8}'
    household.update(
        payload=rf"\\x{payload.hex()}", payload_hash=hashlib.sha256(payload).hexdigest()
    )
    entry = LedgerEntry(
        ledger_no=7,
        epoch=1,
        event_type=row["event_type"],
        subject_id=uuid.UUID(row["subject_id"]),
        content_hash=household["payload_hash"],
        previous_hash=row["previous_hash"],
        actor_type="member",
        actor_id=uuid.UUID(row["actor_id"]),
        at=START + timedelta(milliseconds=700),
    )
    row.update(entry_row(entry))


def household_of_a_checkpoint(copy: Copy) -> None:
    """A record that the ledger does not know, under a number that is something else."""
    copy.submissions.append({**copy.submission(7), "ledger_no": "9"})
    copy.submission(9)["record_id"] = str(uuid.UUID(int=9))


@pytest.mark.parametrize(
    ("damage", "right"),
    [
        (household_missing, 6),
        (byte_changed, 6),
        (bytes_and_their_hash_changed, 6),
        (under_another_id, 6),
        (sent_twice, 6),
        (entry_missing, 6),
        (entry_and_household_missing, 6),
        (entry_changed, 6),
        (checkpoint_changed, 4),
        (another_time, 6),
        (entry_changed_with_its_hash, 6),
        (household_of_a_checkpoint, 8),
    ],
)
def test_what_is_missing_or_changed_ends_the_right_part(
    copy: Copy, damage: Callable[[Copy], None], right: int
) -> None:
    damage(copy)
    assert copy.right_up_to() == right
    random.Random(3).shuffle(copy.entries)  # noqa: S311
    assert copy.right_up_to() == right


@pytest.mark.parametrize(("lost", "right"), [(1, 0), (HIGHEST, HIGHEST - 1)])
def test_the_first_and_the_last_entry(copy: Copy, lost: int, right: int) -> None:
    copy.entries.remove(copy.entry(lost))
    copy.submissions.remove(copy.submission(lost))
    assert copy.right_up_to() == right


def test_the_first_of_several_losses_counts(copy: Copy) -> None:
    copy.submissions.remove(copy.submission(11))
    copy.submissions.remove(copy.submission(3))
    copy.entry(8)["content_hash"] = NO_HASH
    assert copy.right_up_to() == 2
    # The entries are read first. A household that is missing further up makes nothing right again.
    copy.entry(1)["content_hash"] = NO_HASH
    assert copy.right_up_to() == 0


def test_a_file_of_another_moment_is_not_this_copy(copy: Copy) -> None:
    """The database told its last number and hash in the snapshot that the file is made of."""
    before = replace(copy.facts)
    copy.facts = facts_of(HIGHEST, "ab" * 32)
    assert copy.right_up_to() == HIGHEST - 1
    copy.facts = before
    copy.add(HIGHEST + 1)
    assert copy.right_up_to() == HIGHEST - 1
    copy.entries.pop()
    assert copy.right_up_to() == HIGHEST - 1
    copy.submissions.pop()
    assert copy.right_up_to() == HIGHEST


def in_the_words_of_pg_restore(table: str, rows: list[Row]) -> str:
    columns = ", ".join(rows[0])
    data = "\n".join("\t".join(row.values()) for row in rows)
    return (
        "--\n-- PostgreSQL database dump\n--\n\nSET statement_timeout = 0;\n\n"
        f"COPY public.{table} ({columns}) FROM stdin;\n{data}\n\\.\n\n\n"
        "--\n-- PostgreSQL database dump complete\n--\n\n"
    )


@pytest.fixture
def file(copy: Copy, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A folder in the place of the file, and a program that tells what stands in it."""
    program = tmp_path / "pg_restore"
    program.write_text(f"""#!/bin/sh
for word in "$@"; do case "$word" in
  --file=/dev/null) exit "$(cat "{tmp_path}/exit-of-all")" ;;
  --table=*) cat "{tmp_path}/${{word#--table=}}" ;;
esac; done
exit "$(cat "{tmp_path}/exit")"
""")
    program.chmod(program.stat().st_mode | stat.S_IXUSR)
    monkeypatch.setenv("PATH", f"{tmp_path}{os.pathsep}{os.environ['PATH']}")
    (tmp_path / "exit").write_text("0")
    (tmp_path / "exit-of-all").write_text("0")
    for table, rows in (("ledger_entry", copy.entries), ("submission", copy.submissions)):
        (tmp_path / table).write_text(in_the_words_of_pg_restore(table, rows), "utf-8")
    return tmp_path


def test_the_restore_program_reads_the_file(copy: Copy, file: Path) -> None:
    assert right_up_to(file / "dump", copy.facts) == HIGHEST


@pytest.mark.parametrize("table", ["ledger_entry", "submission"])
def test_a_file_that_cannot_be_read_is_no_copy(copy: Copy, file: Path, table: str) -> None:
    whole = (file / table).read_text("utf-8")

    def refused(content: str) -> str:
        (file / table).write_text(content, "utf-8")
        with pytest.raises(CodeError) as error:
            right_up_to(file / "dump", copy.facts)
        return str(error.value)

    assert refused("--\n-- PostgreSQL database dump\n--\n") == "table_not_in_file"
    # It ends in the middle of the rows, though the program calls that a success.
    assert refused(whole[: whole.index("\\.\n")]) == "file_ends_early"
    assert refused(whole.replace("\t", "", 1)) == "unreadable_row"
    # The name of a column stands in the list of the file, which no checksum covers.
    assert refused(whole.replace("_hash", "_hasi", 1)) == "unreadable_row"
    (file / "exit").write_text("1")
    assert refused(whole) == "pg_restore_failed"


def test_a_table_that_is_not_compared_has_to_be_readable_too(copy: Copy, file: Path) -> None:
    (file / "exit-of-all").write_text("1")
    with pytest.raises(CodeError, match="pg_restore_failed"):
        right_up_to(file / "dump", copy.facts)


def test_a_time_that_nobody_can_read(copy: Copy, file: Path) -> None:
    text = (file / "ledger_entry").read_text("utf-8")
    (file / "ledger_entry").write_text(text.replace("2026-01-01", "2026-13-01", 1), "utf-8")
    with pytest.raises(CodeError, match="unreadable_row"):
        right_up_to(file / "dump", copy.facts)
