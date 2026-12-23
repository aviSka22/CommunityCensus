"""The commands that the technical team, a deployment and a test build use for the places."""

import os
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path

import pytest
from tools.synthetic.place_list import FILE, ROOT, next_place_list, place_list

from app.core.areas.cli import main
from app.core.place_files import IN_THIS_REPOSITORY
from tests.areas.conftest import Places
from tests.conftest import system_environment
from tests.databases import CensusDatabase

type Command = Callable[..., int]


@pytest.fixture
def command(database: CensusDatabase, monkeypatch: pytest.MonkeyPatch) -> Command:
    """Run one as the image does, and give its exit code."""

    def run(*words: str, **settings: str) -> int:
        given = {
            "ENVIRONMENT": "test",
            "DATABASE_URL_APP": database.app,
            "OPERATOR_ID": "synthetic.operator",
            **settings,
        }
        for name in list(os.environ):
            monkeypatch.delenv(name)
        for name, value in given.items():
            monkeypatch.setenv(name, value)
        monkeypatch.setattr(sys, "argv", ["app.core.areas", *words])
        return main()

    return run


@pytest.fixture
def folder(tmp_path: Path) -> Callable[[int, str], str]:
    """The files of this repository, at this version, with this text as the made-up list."""

    def make(version: int, text: str) -> str:
        made = tmp_path / f"version {version}"
        (made / FILE).parent.mkdir(parents=True)
        for path in IN_THIS_REPOSITORY.glob("*.csv"):
            (made / path.name).write_bytes(path.read_bytes())
        (made / "VERSION").write_text(f"{version}\n", "utf-8")
        (made / FILE).write_text(text, "utf-8")
        return str(made)

    return make


def loads(places: Places) -> int:
    ((count,),) = places.rows("SELECT count(*) FROM audit_event")
    return int(count)


def test_the_places_come_first_and_then_each_version_of_a_list(
    command: Command,
    places: Places,
    folder: Callable[[int, str], str],
    capsys: pytest.CaptureFixture[str],
) -> None:
    first, second = folder(1, place_list()), folder(2, next_place_list(2))
    base = "272 places added, 0 changed, 0 retired; 219 other names added, 0 retired."
    none = "; 0 other names added, 0 retired."
    # The words of each command, its exit code, what it says, and the entries that there are then.
    steps: list[tuple[list[str], int, str, int]] = [
        (["load-base"], 0, f"base, version 1: {base}", 1),
        (["load-base"], 0, "Nothing changed: there are places.", 1),
        (["load", "synthetic-1", "--folder", first], 0,
         f"synthetic-1, version 1: 30022 places added, 0 changed, 0 retired{none}", 2),
        (["load", "synthetic-1", "--folder", second], 0,
         f"synthetic-1, version 2: 1 places added, 1 changed, 1 retired{none}", 3),
        (["load", "synthetic-1", "--folder", second], 0,
         f"synthetic-1, version 2: 0 places added, 0 changed, 0 retired{none}", 4),
        (["load", "synthetic-1", "--folder", first], 2,
         "these files are at version 1, and version 2 is loaded. Take the newest ones", 4),
        (["load", "base"], 2,
         "synthetic-1 is loaded, and base alone would retire every place of it", 4),
        (["load", "karnataka-7"], 2, "lower/karnataka-7.csv is missing", 4),
        (["load", "villages"], 2, "'villages' is no name of a list, as synthetic-1 is", 4),
    ]  # fmt: skip
    for words, code, says, entries in steps:
        assert command(*words) == code, words
        said = capsys.readouterr()
        assert (said.err if code else said.out) == f"{says}\n", words
        assert (said.out if code else said.err) == "", words
        assert loads(places) == entries, words

    # Each load is traceable to the person who gave the command.
    who = places.rows("SELECT DISTINCT actor_type, actor_label FROM audit_event")
    assert who == [("technical", "synthetic.operator")]
    changed = places.rows("SELECT name_en, status FROM area WHERE changed_in = 2 ORDER BY name_en")
    assert changed == [
        ("Kogilekoppa", "retired"), ("Muttinapura", "active"), ("Navilukatte", "active"),
    ]  # fmt: skip


def test_live_has_the_real_places_and_no_made_up_one(
    command: Command,
    places: Places,
    folder: Callable[[int, str], str],
    capsys: pytest.CaptureFixture[str],
) -> None:
    assert command("load-base", ENVIRONMENT="live") == 0
    capsys.readouterr()
    files = folder(1, place_list())
    assert command("load", "synthetic-1", "--folder", files, ENVIRONMENT="live") == 2
    assert capsys.readouterr().err == "synthetic-1 is made up, and live takes no made-up place\n"
    assert places.rows("SELECT count(*), bool_or(synthetic) FROM area") == [(272, False)]
    assert places.rows("SELECT value FROM config WHERE key = 'places_list_id'") == [("base",)]
    assert loads(places) == 1


def test_a_wrong_file_is_refused_with_its_lines_before_anything_is_written(
    command: Command,
    places: Places,
    folder: Callable[[int, str], str],
    capsys: pytest.CaptureFixture[str],
) -> None:
    assert command("load-base") == 0
    capsys.readouterr()
    wrong = place_list().replace(",Sample ", ",Sample_")
    assert command("load", "synthetic-1", "--folder", folder(1, wrong)) == 2
    said = capsys.readouterr().err.splitlines()
    assert said[0].startswith("lower/synthetic-1.csv:")
    assert "holds more than the two scripts, digits and punctuation" in said[0]
    assert (len(said), said[-1].split()[-1]) == (21, "more")
    assert places.rows("SELECT count(*) FROM area") == [(272,)]


def test_what_is_missing_or_away_is_said_without_a_value(
    command: Command, capsys: pytest.CaptureFixture[str]
) -> None:
    for name in ("OPERATOR_ID", "ENVIRONMENT"):
        assert command("load-base", **{name: ""}) == 2
        assert f"{name} is missing" in capsys.readouterr().err
    hidden = "synthetic-hidden-word"
    address = f"postgresql://census_app:{hidden}@127.0.0.1:1/none"
    assert command("load-base", DATABASE_URL_APP=address) == 1
    said = capsys.readouterr().err
    assert "does not answer" in said
    assert hidden not in said
    assert "127.0.0.1" not in said


def test_a_developer_loads_the_made_up_list_with_one_command(
    database: CensusDatabase, places: Places
) -> None:
    """It writes the list first. No commit has it."""
    done = subprocess.run(
        [ROOT / "tools/load-places/load", "synthetic-1"],
        env=system_environment() | {
            "ENVIRONMENT": "development", "DATABASE_URL_APP": database.app,
            "OPERATOR_ID": "synthetic.operator",
        },
        capture_output=True, text=True, check=False, timeout=120,
    )  # fmt: skip
    assert done.returncode == 0, done.stderr
    # On a database that has no place at all, so with the 272.
    assert "synthetic-1, version 1: 30294 places added" in done.stdout
    assert places.rows("SELECT value FROM config WHERE key = 'places_list_id'") == [
        ("synthetic-1",)
    ]
