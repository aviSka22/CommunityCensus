"""The commands of the technical team for the form."""

import json
import os
import subprocess
import sys
import uuid
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from tools.synthetic.members import add_member

from app.core.db import transaction
from app.modules.forms.cli import main
from tests.conftest import system_environment
from tests.databases import CensusDatabase
from tests.forms.conftest import Forms
from tests.forms.samples import FOLDER, VERSION_2, added, changed, form_of
from tests.forms.test_location_rules import IN_SHIVAMOGGA
from tests.forms.test_location_rules import rules as location_rules

ROOT = FOLDER.parents[2]
SECOND = str(Path(__file__).with_name("fixtures") / "form-v0002.json")

type Command = Callable[..., int]


@pytest.fixture
def command(database: CensusDatabase, monkeypatch: pytest.MonkeyPatch) -> Command:
    """Run one as ``tools/ops/forms`` does, and give its exit code."""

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
        monkeypatch.setattr(sys, "argv", ["tools/ops/forms", *words])
        return main()

    return run


@pytest.fixture
def places(forms: Forms) -> None:
    """A deployment brings them before the form."""
    forms.load_places()


@pytest.mark.usefixtures("places")
def test_each_change_is_one_entry_and_none_has_a_word_of_the_form(
    command: Command, forms: Forms, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    rules, wrong = str(tmp_path / "rules.json"), str(tmp_path / "wrong.json")
    Path(rules).write_bytes(location_rules("try", IN_SHIVAMOGGA))
    Path(wrong).write_bytes(location_rules("off", {**IN_SHIVAMOGGA, "name_en": "Udupi"}))
    member = uuid.uuid4()
    with transaction(forms.engine) as db:
        add_member(db, member, phone=member)
    soon = datetime.now(UTC) + timedelta(hours=47)
    start = (soon + timedelta(hours=2)).isoformat()
    # The words of each command, its exit code, the entries that it adds, and what it says.
    steps: list[tuple[list[str], int, list[str], str]] = [
        (["validate", "form-v0001.json"], 0, [], "This can be loaded as version 1."),
        (["load-base"], 0, ["form.version_loaded", "form.location_rule_changed"],
         "Version 1 is published and starts at"),
        (["load-base"], 0, [], "Nothing changed: there is a form."),
        (["validate", SECOND], 0, [], "This can be loaded as version 2."),
        (["load", SECOND], 0, ["form.version_loaded"], "Version 2 is testing."),
        (["load", SECOND], 0, [], "Nothing changed: Version 2 is testing."),
        (["validate", SECOND], 0, [], "This is loaded. Version 2 is testing."),
        (["publish", "2", "--starts-at", soon.isoformat()], 2, [], "start_too_soon: "),
        (["publish", "3", "--starts-at", start], 2, [], "unknown_version: "),
        (["publish", "2", "--starts-at", start], 0, ["form.version_published"],
         "Version 2 is published and starts at"),
        (["publish", "2", "--starts-at", start], 0, [], "Nothing changed: Version 2 is published"),
        (["withdraw", "1"], 2, [], "last_usable: "),
        (["withdraw", "2"], 0, ["form.version_withdrawn"], "Version 2 is withdrawn."),
        (["withdraw", "2"], 0, [], "Nothing changed: Version 2 is withdrawn."),
        (["test-group", str(member), "on"], 0, ["form.test_group_changed"],
         "The member is in the test group."),
        (["test-group", str(member), "on"], 0, [],
         "Nothing changed: The member is in the test group."),
        (["test-group", str(member), "off"], 0, ["form.test_group_changed"],
         "The member is not in the test group."),
        (["test-group", str(uuid.uuid4()), "on"], 2, [], "unknown_member: "),
        (["location-rules", "check"], 0, [], "This can be applied."),
        (["location-rules", "check", rules], 0, [], "This can be applied."),
        (["location-rules", "apply", rules], 0, ["form.location_rule_changed"],
         "The location rule of Shivamogga is required."),
        (["location-rules", "apply", rules], 0, [],
         "Nothing changed: these are the location rules."),
        (["location-rules", "check", wrong], 2, [], "Udupi: the ID "),
        (["location-rules", "apply", wrong], 2, [], "Udupi: the ID "),
        (["location-rules", "apply", SECOND], 2, [], "bad_shape: state: "),
    ]  # fmt: skip
    entries = ["places.list_loaded"]
    for words, code, adds, says in steps:
        assert command(*words) == code, words
        said = capsys.readouterr()
        assert (said.err if code else said.out).startswith(says), words
        assert (said.out if code else said.err) == "", words
        entries += adds
        assert [action for action, _ in forms.audit()] == entries, words

    everything = json.dumps(
        [list(row) for row in forms.rows("SELECT * FROM audit_event")], default=str,
        ensure_ascii=False,
    )  # fmt: skip
    form = form_of(VERSION_2)
    wordings = [form.consent.text, *(asked.label for asked in form.questions)]
    wordings += [option for asked in form.questions for option in asked.options or ()]
    assert not [words.en for words in wordings if words.kn in everything or words.en in everything]
    assert "synthetic.operator" in everything


def test_a_new_server_gets_the_form_and_the_first_location_rule_once(
    command: Command, forms: Forms, capsys: pytest.CaptureFixture[str]
) -> None:
    assert command("load-base") == 2
    assert capsys.readouterr().err.startswith("places_missing: ")
    # Both or neither: a deployment that stops here begins again from nothing.
    assert forms.audit() == []
    forms.load_places()
    assert command("load-base") == 0
    form, rule = capsys.readouterr().out.splitlines()
    assert form.startswith("Version 1 is published and starts at ")
    assert rule == "The location rule of Karnataka is try."
    assert command("load-base") == 0
    assert capsys.readouterr().out.splitlines() == [
        "Nothing changed: there is a form.", "Nothing changed: there is a location rule."
    ]  # fmt: skip


def test_a_server_from_before_the_location_rules_gets_the_first_one(
    command: Command, forms: Forms, capsys: pytest.CaptureFixture[str]
) -> None:
    forms.load_places()
    forms.load_base()
    assert command("load-base") == 0
    assert capsys.readouterr().out.splitlines() == [
        "Nothing changed: there is a form.", "The location rule of Karnataka is try."
    ]  # fmt: skip


@pytest.mark.usefixtures("places")
def test_a_wrong_file_is_refused_before_anything_is_written(
    command: Command, forms: Forms, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert command("load-base") == 0
    wrong = tmp_path / "wrong.json"
    wrong.write_bytes(changed(VERSION_2, lambda form: form["questions"].pop(0)))
    for name in ("validate", "load"):
        assert command(name, str(wrong)) == 2
        said = capsys.readouterr().err
        assert "question_removed: consent_count: " in said
    assert [action for action, _ in forms.audit()] == [
        "places.list_loaded", "form.version_loaded", "form.location_rule_changed"
    ]  # fmt: skip
    assert command("load", "form-v0099.json") == 2
    assert "form-v0099.json: No such file or directory" in capsys.readouterr().err


@pytest.mark.usefixtures("places")
def test_nine_added_questions_are_told(
    command: Command, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert command("load-base") == 0
    many = tmp_path / "many.json"
    many.write_bytes(
        changed(VERSION_2, lambda form: form["questions"].extend(map(added, range(4, 10))))
    )
    assert command("load", str(many)) == 0
    said = capsys.readouterr()
    assert said.err.startswith("Look at this: many_added_questions: questions: more than 8")
    assert "Version 2 is testing." in said.out


@pytest.mark.usefixtures("places")
def test_live_says_why_it_holds_a_version_back(
    command: Command, forms: Forms, capsys: pytest.CaptureFixture[str]
) -> None:
    held_back = "On live this can be loaded only as withdrawn: placeholder ("
    assert command("validate", "form-v0001.json", ENVIRONMENT="live") == 0
    assert held_back in capsys.readouterr().out
    assert command("load", "form-v0001.json", ENVIRONMENT="live") == 2
    assert capsys.readouterr().err.startswith(held_back)
    assert [action for action, _ in forms.audit()] == ["places.list_loaded"]
    assert command("load-base", ENVIRONMENT="live") == 0
    assert capsys.readouterr().out.startswith("Version 1 is withdrawn.")
    assert command("load", SECOND, "--withdrawn", ENVIRONMENT="live") == 0
    assert capsys.readouterr().out.startswith("Version 2 is withdrawn.")
    loaded = [detail for action, detail in forms.audit() if action == "form.version_loaded"]
    assert [detail and detail["status"] for detail in loaded] == ["withdrawn"] * 2


def test_a_start_names_its_zone(command: Command, capsys: pytest.CaptureFixture[str]) -> None:
    for start in ("2027-01-20T06:00", "tomorrow"):
        with pytest.raises(SystemExit) as stopped:
            command("publish", "2", "--starts-at", start)
        assert stopped.value.code == 2
        assert "--starts-at" in capsys.readouterr().err


def test_what_is_missing_or_away_is_said_without_a_value(
    command: Command, capsys: pytest.CaptureFixture[str]
) -> None:
    assert command("load-base", OPERATOR_ID="") == 2
    assert "OPERATOR_ID is missing" in capsys.readouterr().err
    hidden = "synthetic-hidden-word"
    address = f"postgresql://census_app:{hidden}@127.0.0.1:1/none"
    assert command("load-base", DATABASE_URL_APP=address) == 1
    said = capsys.readouterr().err
    assert "does not answer" in said
    assert hidden not in said
    assert "127.0.0.1" not in said


def test_the_script_checks_the_location_rules_with_no_database_and_no_setting() -> None:
    done = subprocess.run(
        [ROOT / "tools/ops/forms", "location-rules", "check"],
        env=system_environment(), capture_output=True, text=True, check=False, timeout=60,
    )  # fmt: skip
    assert done.returncode == 0, done.stderr
    first, state, *_ = done.stdout.splitlines()
    assert first == "This can be applied. Every other district follows the state."
    assert state.startswith("Karnataka: ")


def test_the_script_prints_a_file_as_a_table_in_both_languages() -> None:
    """With no database and no setting: the committee may ask for it anywhere."""
    done = subprocess.run(
        [ROOT / "tools/ops/forms", "sheet", SECOND],
        env=system_environment(), capture_output=True, text=True, check=False, timeout=60,
    )  # fmt: skip
    assert done.returncode == 0, done.stderr
    lines = done.stdout.splitlines()
    form = form_of(VERSION_2)
    for asked in form.questions:
        assert any(
            line.startswith(f"| **{asked.code}** | {asked.label.en} | {asked.label.kn} | ")
            for line in lines
        ), asked.code
        for option in asked.options or ():
            assert any(line.startswith(f"| {option.code} | {option.en} |") for line in lines)
    assert sum(line.startswith("| sc") for line in lines) == 26
    for line in (
        ("| **q002** | What is the electricity used for? | ವಿದ್ಯುತ್ ಯಾವುದಕ್ಕೆ ಬಳಸುತ್ತಾರೆ? | "
         "step household, multi_choice, may be left out, only when q001 is yes, added |\n"),
        "| kutcha | Kutcha: mud or thatch | ಕಚ್ಚಾ: ಮಣ್ಣು ಅಥವಾ ಗುಡಿಸಲು | placeholder, retired |\n",
        ("| **studying** | Studying now? | ಈಗ ಓದುತ್ತಿದ್ದಾರೆಯೇ? | "
         "each member, single_choice, must be answered, age 3 to 25 |\n"),
    ):  # fmt: skip
        assert line in done.stdout
