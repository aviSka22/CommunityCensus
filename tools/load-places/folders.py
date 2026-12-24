"""The place files of this checkout and those of earlier commits."""

import subprocess
from pathlib import Path

from app.core.place_files import IN_THIS_REPOSITORY, SYNTHETIC, in_folder

ROOT = Path(__file__).resolve().parents[2]
_PATH = "data/reference/places"

type Folder = dict[str, str]
"""The texts of `VERSION` and of the CSV files, by their names in the folder."""


def here() -> Folder:
    """As they stand, committed or not. Made-up lists are left out: no commit has one."""
    read = in_folder(IN_THIS_REPOSITORY)
    names = [path.relative_to(IN_THIS_REPOSITORY).as_posix() for path in _files()]
    return {name: read(name) or "" for name in names if not _is_made_up(name)}


def at(commit: str) -> Folder:
    """As that commit has them. Nothing, when it is older than they are."""
    names = _git("ls-tree", "-r", "--name-only", commit, "--", _PATH).splitlines()
    names = [name.removeprefix(f"{_PATH}/") for name in names]
    return {name: text_at(commit, name) for name in names if _is_ours(name)}


def text_at(commit: str, name: str) -> str:
    return _git("show", f"{commit}:{_PATH}/{name}")


def last_stampings() -> list[Folder]:
    """The files at the last stamping and at the one before it, the newest first.

    Two, because the last one may have been made by hand, and not for every row.
    """
    return [at(commit) for commit in commits_of("VERSION")[:2]]


def commits_of(name: str) -> list[str]:
    """Each commit up to this one that added or changed the file, the newest first."""
    commits = _git("log", "--format=%H", "--diff-filter=AM", "--", f"{_PATH}/{name}")
    return commits.splitlines()


def last_green() -> str:
    """The last commit of the build branch that passed CI, or nothing."""
    return _said("tools/checks/last-green").strip()


def lists_of(folder: Folder) -> list[str]:
    """The IDs of the lists of hoblis, villages and wards in it."""
    return [
        name.removeprefix("lower/").removesuffix(".csv")
        for name in folder
        if name.startswith("lower/")
    ]


def _files() -> list[Path]:
    return [IN_THIS_REPOSITORY / "VERSION", *sorted(IN_THIS_REPOSITORY.rglob("*.csv"))]


def _is_ours(name: str) -> bool:
    return name == "VERSION" or name.endswith(".csv")


def _is_made_up(name: str) -> bool:
    return SYNTHETIC.fullmatch(Path(name).stem) is not None


def _git(*command: str) -> str:
    return _said("git", *command)


def _said(*command: str) -> str:
    """What it prints. A question that it cannot answer is an error, and no answer."""
    return subprocess.run(
        command, cwd=ROOT, check=True, stdout=subprocess.PIPE, encoding="utf-8"
    ).stdout
