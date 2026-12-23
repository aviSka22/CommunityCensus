"""A change of the place files is checked and stamped, so that every phone hears of it (S14)."""

import csv
import io
import shutil
import subprocess
import uuid
from collections.abc import Callable
from pathlib import Path

import pytest
from faults import faults_of
from folders import ROOT, Folder, here
from stamping import stamped

from app.core.place_files import RefusedPlacesError

# No official list. It stands in these tests alone, and in no commit.
LOWER = "lower/karnataka-999.csv"
NEW_LIST = """\
level,district_name,taluk_name,hobli_name,name_en,name_kn,source_code,area_id,status,changed_in
hobli,Mysuru,Mysuru,,Sample One,ಮಾದರಿ ಒಂದು,1,,active,
hobli,Mysuru,Mysuru,,Sample Two,ಮಾದರಿ ಎರಡು,2,,active,
village,Mysuru,Mysuru,Sample One,Sample A,ಮಾದರಿ ಅ,3,,active,
village,Mysuru,Mysuru,Sample One,Sample B,ಮಾದರಿ ಆ,4,,active,
village,Mysuru,Mysuru,Sample One,Sample C,ಮಾದರಿ ಇ,5,,active,
ward,Mysuru,Mysuru,Sample Two,Sample D,ಮಾದರಿ ಈ,6,,active,
"""
SHORT_FORM = "taluk,Mandya,Krishnarajpet,K.R. Pet,short_form,session_awaiting_review,1\n"

type Rows = list[dict[str, str]]


def rows_of(folder: Folder, name: str = LOWER) -> Rows:
    return list(csv.DictReader(io.StringIO(folder[name])))


def in_version(folder: Folder, version: int) -> set[str]:
    """The names of all rows that say so, a district's or taluk's in a list of its own."""
    fixed = rows_of(folder, "area-ids.csv")
    found = {row["taluk_name"] or row["district_name"] or "Karnataka" for row in fixed
             if row["changed_in"] == str(version)}  # fmt: skip
    for name in ("aliases.csv", LOWER):
        found |= {row.get("alias") or row["name_en"] for row in rows_of(folder, name)
                  if row["changed_in"] == str(version)}  # fmt: skip
    return found


def changed(folder: Folder, name: str, old: str, new: str) -> Folder:
    assert folder[name].count(old) == 1, old
    return folder | {name: folder[name].replace(old, new)}


@pytest.fixture(scope="module")
def committed() -> Folder:
    """The files of the repository, with a small list that is stamped."""
    files = here()
    return stamped(files | {LOWER: NEW_LIST}, [files])


def test_nothing_is_written_when_nothing_changed(committed: Folder) -> None:
    assert stamped(here(), [here()]) == here()
    assert stamped(committed, [committed]) == committed


def test_a_made_up_list_that_lies_on_this_machine_is_left_out(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """No commit has one, so each of its rows would look like a change."""
    (tmp_path / "lower").mkdir()
    for name in ("VERSION", "lower/synthetic-1.csv", LOWER):
        (tmp_path / name).write_text("1\n", "utf-8")
    monkeypatch.setattr("folders.IN_THIS_REPOSITORY", tmp_path)
    assert set(here()) == {"VERSION", LOWER}


def test_a_new_list_gets_its_ids_and_the_next_version(committed: Folder) -> None:
    before = here()
    version = int(before["VERSION"]) + 1
    assert committed["VERSION"] == f"{version}\n"
    ids = [row["area_id"] for row in rows_of(committed)]
    assert len(set(ids)) == 6
    assert {uuid.UUID(area_id).version for area_id in ids} == {4}
    assert in_version(committed, version) == {
        "Sample One", "Sample Two", "Sample A", "Sample B", "Sample C", "Sample D",
    }  # fmt: skip
    assert {name for name in committed if committed[name] != before.get(name)} == {LOWER, "VERSION"}
    # Before the commit it can be run again: the IDs and the version stay.
    assert stamped(committed, [before]) == committed


def test_what_phones_must_hear_has_the_new_version_and_nothing_else(committed: Folder) -> None:
    version = int(committed["VERSION"])
    lines = committed[LOWER].splitlines(keepends=True)
    gone = next(line for line in lines if ",Sample C," in line)
    now = committed | {LOWER: committed[LOWER].replace(gone, "")}
    now[LOWER] += "village,Mysuru,Mysuru,Sample Two,Sample E,ಮಾದರಿ ಉ,7,,active,\n"
    now = changed(now, LOWER, "ಮಾದರಿ ಅ", "ಮಾದರಿ ಆಆ")
    # Another code of its source is nothing that a phone holds.
    now = changed(now, LOWER, "ಮಾದರಿ ಆ,4", "ಮಾದರಿ ಆ,44")
    now = changed(now, "district-names.csv", "Yadgir,ಯಾದಗಿರಿ", "Yadgir,ಯಾದಗಿರ")
    now = changed(now, "aliases.csv", SHORT_FORM, SHORT_FORM.replace("K.R. Pet", "K.R.P."))

    new = stamped(now, [committed])
    assert new["VERSION"] == f"{version + 1}\n"
    # The other name that is gone has no row to say so, so its taluk says it.
    assert in_version(new, version + 1) == {
        "Sample A", "Sample C", "Sample E", "Yadgir", "K.R.P.", "Krishnarajpet",
    }  # fmt: skip
    assert [row["name_en"] for row in rows_of(new) if row["status"] == "retired"] == ["Sample C"]
    assert [row["area_id"] for row in rows_of(new)[:-2]] == [
        row["area_id"] for row in rows_of(committed) if row["name_en"] != "Sample C"
    ]
    assert stamped(new, [committed]) == stamped(new, [new, committed]) == new


@pytest.mark.parametrize(
    ("change", "said"),
    [
        # A village that lies in another hobli is another place.
        (
            lambda files: changed(
                files, LOWER, "Mysuru,Sample One,Sample A,", "Mysuru,Sample Two,Sample A,"
            ),
            "village Sample A",
        ),
        (lambda files: changed(files, LOWER, "ward,", "village,"), "changed its level"),
        # The same list as its source sends it again, without our IDs.
        (lambda files: files | {LOWER: NEW_LIST}, "the taluk has two hoblis of this name"),
        (lambda files: changed(files, LOWER, "ಮಾದರಿ ಅ", "Sample"), "holds no Kannada letter"),
        (
            lambda files: files | {"area-ids.csv": with_another_id(files, "Yadgir", "Shorapur")},
            "taluk / Yadgir / Shorapur had the ID",
        ),
    ],
)
def test_what_can_not_be_told_to_phones_is_refused(
    committed: Folder, change: Callable[[Folder], Folder], said: str
) -> None:
    with pytest.raises(RefusedPlacesError, match=said):
        stamped(change(committed), [committed])


def with_another_id(files: Folder, district: str, taluk: str) -> str:
    rows = rows_of(files, "area-ids.csv")
    (old,) = (
        row["area_id"]
        for row in rows
        if (row["district_name"], row["taluk_name"]) == (district, taluk)
    )
    return files["area-ids.csv"].replace(old, str(uuid.uuid4()))


def without(files: Folder, name: str, part: str) -> Folder:
    """Without the one line that has this in it."""
    lines = files[name].splitlines(keepends=True)
    (line,) = (line for line in lines if part in line)
    return files | {name: files[name].replace(line, "")}


@pytest.mark.parametrize(
    ("change", "said"),
    [
        (lambda files: files, []),
        (
            lambda files: files | {"area-ids.csv": with_another_id(files, "Mysuru", "Mysuru")},
            ["taluk / Mysuru / Mysuru had the ID "],
        ),
        (
            lambda files: files | {"area-ids.csv": with_another_id(files, "Mysuru", "")},
            ["district / Mysuru had the ID "],
        ),
        (
            lambda files: changed(files, "taluk-names.csv", "ಸುರಪುರ", "ಶೋರಾಪುರ"),
            ["Shorapur is not ಸುರಪುರ"],
        ),
        (
            # The same other name in both files, so only the supplied list can tell.
            lambda files: changed(
                changed(files, "area-ids.csv", "Yadgir,Shahapur", "Yadgir,Shahpur"),
                "taluk-names.csv", "Yadgir,Shahapur", "Yadgir,Shahpur",
            ),
            ["does not have the names of data/boundaries/karnataka_taluks_list.csv"],
        ),
        (
            lambda files: changed(files, LOWER, "Sample A", "Sample Z"),
            ["village Sample Z ("],
        ),
        (lambda files: changed(files, LOWER, "ಮಾದರಿ ಅ", ""), [f"{LOWER}:4: name_kn is empty"]),
        (lambda files: without(files, LOWER, "Sample B"), ["village Sample B ("]),
        (
            lambda files: without(files, "aliases.csv", "K.R. Pet,"),
            ["rows are gone, and that is not stamped"],
        ),
        (
            lambda files: {name: text for name, text in files.items() if name != LOWER},
            [f"{LOWER} is missing"],
        ),
        (
            lambda files: {name: text for name, text in files.items() if name != "area-ids.csv"},
            ["area-ids.csv is missing"],
        ),
    ],
)  # fmt: skip
def test_the_check_tells_every_fault(
    committed: Folder, change: Callable[[Folder], Folder], said: list[str]
) -> None:
    faults = faults_of(change(committed), earlier=[committed], ids=[committed["area-ids.csv"]])
    for part in said:
        assert any(part in fault for fault in faults), faults
    assert bool(faults) == bool(said)


class Repository:
    """A repository of the test's own, with the place files and the commands."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder
        for path in (
            ".gitignore", "data/reference/places", "data/boundaries/karnataka_taluks_list.csv",
            "tools/__init__.py", "tools/load-places", "tools/synthetic", "server/app/__init__.py",
            "server/app/core/__init__.py", "server/app/core/place_files", "server/app/core/text",
        ):  # fmt: skip
            (folder / path).parent.mkdir(parents=True, exist_ok=True)
            source = ROOT / path
            if source.is_dir():
                shutil.copytree(source, folder / path, ignore=shutil.ignore_patterns("__pycache__"))
            else:
                shutil.copy2(source, folder / path)
        green = folder / "tools/checks/last-green"
        green.parent.mkdir()
        green.write_text("#!/bin/sh\ncat green-commit\n", "utf-8")
        green.chmod(0o755)
        self._git("init", "--quiet")

    def commit(self) -> str:
        self._git("add", "--all")
        self._git("commit", "--quiet", "--allow-empty", "--message", "Synthetic")
        return self._git("rev-parse", "HEAD").strip()

    def change(self, name: str, old: str, new: str) -> None:
        path = self.folder / "data/reference/places" / name
        text = path.read_text("utf-8")
        assert text.count(old) == 1, old
        path.write_text(text.replace(old, new), "utf-8")

    def run(self, command: str, *options: str) -> tuple[int, str]:
        """With a Python that has nothing installed, as a machine that only builds the app."""
        done = subprocess.run(
            ["python3", "-S", "-E", f"tools/load-places/{command}", *options],
            cwd=self.folder, capture_output=True, text=True, check=False,
        )  # fmt: skip
        return done.returncode, done.stderr if done.returncode else done.stdout

    def _git(self, *command: str) -> str:
        who = ("user.name=Synthetic", "user.email=synthetic@example.org", "commit.gpgsign=false")
        settings = [part for setting in who for part in ("-c", setting)]
        return subprocess.run(
            ["git", *settings, *command], cwd=self.folder, check=True, capture_output=True,
            text=True,
        ).stdout  # fmt: skip


@pytest.fixture
def repository(tmp_path: Path) -> Repository:
    return Repository(tmp_path / "repository")


def test_a_committed_id_never_changes(repository: Repository) -> None:
    """Not even when the change itself is committed, or stamped."""
    repository.commit()
    code, said = repository.run("check")
    assert (code, said.splitlines()[0]) == (
        0,
        "base, version 1: 272 places, 219 other names",
    )
    ids = here()["area-ids.csv"]
    old = next(row["area_id"] for row in rows_of(here(), "area-ids.csv") if row["level"] == "state")
    repository.change("area-ids.csv", old, str(uuid.uuid4()))
    assert repository.run("check") == (1, f"state had the ID {old}\n")
    code, said = repository.run("stamp")
    assert (code, said) == (2, f"state had the ID {old}\nNothing was written.\n")
    repository.commit()
    assert repository.run("check") == (1, f"state had the ID {old}\n")
    assert ids == here()["area-ids.csv"]


def test_a_change_is_stamped_and_committed(repository: Repository) -> None:
    repository.commit()
    repository.change("taluk-names.csv", "Yadgir,Yadgir,ಯಾದಗಿರಿ", "Yadgir,Yadgir,ಯಾದಗಿರ")
    code, said = repository.run("check")
    assert code == 1
    assert said.startswith("taluk Yadgir (")
    assert "is new or changed, and not stamped" in said
    assert repository.run("stamp") == (0, "Version 2. Written: VERSION, area-ids.csv\n")
    for _ in range(2):
        code, said = repository.run("check")
        assert code == 0, said
        assert said.startswith("base, version 2: 272 places")
        assert "synthetic-1, version 2: 30294 places" in said
        assert repository.run("stamp") == (0, "Version 2. Written: nothing\n")
        repository.commit()


def test_a_version_that_was_raised_by_hand_is_no_stamp(repository: Repository) -> None:
    repository.commit()
    repository.change("taluk-names.csv", "Yadgir,Yadgir,ಯಾದಗಿರಿ", "Yadgir,Yadgir,ಯಾದಗಿರ")
    repository.change("VERSION", "1", "2")
    repository.commit()
    code, said = repository.run("check")
    assert code == 1
    assert "is new or changed, and not stamped" in said
    assert repository.run("stamp") == (0, "Version 3. Written: VERSION, area-ids.csv\n")
    assert repository.run("check")[0] == 0


def test_ci_compares_with_the_last_green_commit_too(repository: Repository) -> None:
    """More than one version that was raised by hand hides a change from the last stampings."""
    green = repository.commit()
    repository.change("taluk-names.csv", "Yadgir,Yadgir,ಯಾದಗಿರಿ", "Yadgir,Yadgir,ಯಾದಗಿರ")
    for version in (2, 3, 4):
        repository.change("VERSION", str(version - 1), str(version))
        repository.commit()
    assert repository.run("check")[0] == 0
    (repository.folder / "green-commit").write_text(green, "utf-8")
    code, said = repository.run("check", "--last-green")
    assert code == 1
    assert "is new or changed, and not stamped" in said


def test_before_there_is_a_green_commit_the_check_goes_on_without(repository: Repository) -> None:
    repository.commit()
    (repository.folder / "green-commit").write_text("", "utf-8")
    assert repository.run("check", "--last-green")[0] == 0
    # A question that has no answer is an error, and does not pass for "there is none".
    (repository.folder / "green-commit").unlink()
    assert repository.run("check", "--last-green")[0] == 1
