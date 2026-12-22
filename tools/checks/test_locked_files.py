"""The check on the databases that were copied off a phone."""

import secrets
import shutil
import sqlite3
from pathlib import Path

import pytest

from tools.checks.locked_files import problems

MEMBERS = [f"member-{number}f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01.db" for number in range(3)]


def plain(file: Path) -> None:
    connection = sqlite3.connect(file)
    connection.execute("CREATE TABLE record (id TEXT)")
    connection.commit()
    connection.close()


@pytest.fixture
def copies(tmp_path: Path) -> tuple[Path, Path]:
    """Two equal copies of a folder in which every member's database is locked."""
    first, later = tmp_path / "first", tmp_path / "later"
    first.mkdir()
    for name in MEMBERS:
        (first / name).write_bytes(secrets.token_bytes(8192))
        (first / f"{name}-wal").write_bytes(secrets.token_bytes(4096))
    plain(first / "device-index.db")
    (first / "first-run").touch()
    shutil.copytree(first, later)
    return first, later


def test_locked_files_are_right(copies: tuple[Path, Path]) -> None:
    assert problems(*copies, len(MEMBERS)) == []


def test_the_member_who_used_the_app_may_change_their_own_file(copies: tuple[Path, Path]) -> None:
    first, later = copies
    (later / MEMBERS[0]).write_bytes(b"new")
    assert problems(first, later, len(MEMBERS)) == []
    (later / f"{MEMBERS[1]}-wal").write_bytes(b"new")
    assert problems(first, later, len(MEMBERS)) == [
        "2 members' databases changed while one member used the app"
    ]


def test_a_database_that_opens_is_found(copies: tuple[Path, Path]) -> None:
    first, later = copies
    (first / MEMBERS[2]).unlink()
    plain(first / MEMBERS[2])
    assert problems(first, later, len(MEMBERS)) == [f"{MEMBERS[2]} opens without its key"]


def test_a_missing_file_and_a_blind_check_are_found(copies: tuple[Path, Path]) -> None:
    first, later = copies
    (first / "device-index.db").write_bytes(b"not a database, and long enough to be looked at" * 90)
    (later / MEMBERS[1]).unlink()
    assert problems(first, later, len(MEMBERS)) == [
        "2 members' databases, not 3",
        "device-index.db does not open, so nothing is shown of the others",
    ]
