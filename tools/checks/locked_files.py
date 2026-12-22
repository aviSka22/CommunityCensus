"""Whether the members' databases, copied off a phone, are of any use without their keys."""

import re
import sqlite3
from pathlib import Path

# One per member who signed in, in the folder `census-db` of the app.
MEMBER_FILE = re.compile(r"member-[0-9a-f-]{36}\.db")
INDEX = "device-index.db"
PLAIN = b"SQLite format 3\x00"


def opens(file: Path) -> bool:
    """As any reader of SQLite files would try it. The copy is only read."""
    connection = sqlite3.connect(f"{file.as_uri()}?mode=ro&immutable=1", uri=True)
    try:
        connection.execute("SELECT count(*) FROM sqlite_master").fetchone()
    except sqlite3.DatabaseError as error:
        if "not a database" in str(error):
            return False
        raise
    finally:
        connection.close()
    return True


def member_files(folder: Path) -> dict[str, bytes]:
    """The database of each member, with its log where it has one."""
    names = sorted(file.name for file in folder.iterdir() if MEMBER_FILE.fullmatch(file.name))
    logs = {name: folder / f"{name}-wal" for name in names}
    return {
        name: (folder / name).read_bytes() + (log.read_bytes() if log.exists() else b"")
        for name, log in logs.items()
    }


def problems(first: Path, later: Path, members: int) -> list[str]:
    """What is wrong in two copies of the folder, before and after one member used the app."""
    before, after = member_files(first), member_files(later)
    found = [
        f"{len(files)} members' databases, not {members}"
        for files in (before, after)
        if len(files) != members
    ]
    # Shows that this check would notice a database that opens.
    if not opens(first / INDEX):
        found.append(f"{INDEX} does not open, so nothing is shown of the others")
    for name, content in before.items():
        if PLAIN in content or opens(first / name):
            found.append(f"{name} opens without its key")
    changed = [name for name in before if before[name] != after.get(name)]
    if len(changed) > 1:
        found.append(f"{len(changed)} members' databases changed while one member used the app")
    return found
