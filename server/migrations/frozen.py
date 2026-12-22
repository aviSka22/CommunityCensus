"""A committed revision never changes (PA-51).

``versions.lock`` holds one line per revision file: its SHA-256 and its name. A new revision
brings its own line. A mistake in an old one is repaired by a new one.

    python -m migrations.frozen          check
    python -m migrations.frozen --add    add the lines of new revision files
"""

import hashlib
import subprocess
import sys
from collections.abc import Iterable
from pathlib import Path

from alembic.script import ScriptDirectory
from alembic.util import CommandError

from migrations.upgrade import FOLDER, configuration

LOCK = "versions.lock"


def _files(folder: Path) -> dict[str, str]:
    return {
        path.name: hashlib.sha256(path.read_bytes()).hexdigest()
        for path in sorted((folder / "versions").glob("*.py"))
    }


def _lines(lock: str) -> dict[str, str]:
    """File name to hash."""
    pairs = (line.split() for line in lock.splitlines() if line.strip())
    return {name: digest for digest, name in pairs}


def problems(folder: Path = FOLDER, earlier_locks: Iterable[str] = ()) -> list[str]:
    """What is wrong with the revisions of this folder, given every lock file ever committed."""
    files = _files(folder)
    locked = _lines((folder / LOCK).read_text("utf-8"))
    found = [f"{name} is in {LOCK} and its file is gone" for name in locked if name not in files]
    for name, digest in files.items():
        if name not in locked:
            found.append(f"{name} has no line in {LOCK}")
        elif locked[name] != digest:
            found.append(f"{name} was changed after its line was written")
    committed = {pair for lock in earlier_locks for pair in _lines(lock).items()}
    found += [
        f"the committed line of {name} was changed or removed"
        for name, digest in sorted(committed)
        if locked.get(name) != digest
    ]
    try:
        heads = ScriptDirectory.from_config(configuration(folder)).get_heads()
    except (CommandError, KeyError) as error:
        return [*found, f"the revisions form no chain: {type(error).__name__}"]
    if len(heads) != 1:
        found.append(f"there must be one head, and there are {len(heads)}: {', '.join(heads)}")
    return found


def committed_locks() -> list[str]:
    """The lock file as it stood in every commit that this one holds."""

    def git(*words: str) -> str:
        return subprocess.run(  # noqa: S603 - git with words of our own
            ["git", *words],  # noqa: S607
            cwd=FOLDER,
            check=True,
            stdout=subprocess.PIPE,
            encoding="utf-8",
        ).stdout

    if git("rev-parse", "--is-shallow-repository").strip() == "true":
        raise SystemExit("frozen: this clone has no history; fetch it all first")
    commits = git("log", "--format=%H", "--diff-filter=d", "--", LOCK).split()
    return [git("show", f"{commit}:./{LOCK}") for commit in commits]


def main() -> int:
    lock = FOLDER / LOCK
    if "--add" in sys.argv[1:]:
        known = _lines(lock.read_text("utf-8")) if lock.exists() else {}
        lines = {**_files(FOLDER), **known}
        text = "".join(f"{digest}  {name}\n" for name, digest in sorted(lines.items()))
        lock.write_text(text, "utf-8")
    found = problems(earlier_locks=committed_locks())
    for problem in found:
        sys.stderr.write(f"frozen: {problem}\n")
    if not found:
        sys.stdout.write(f"{len(_files(FOLDER))} revisions, unchanged, one head\n")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
