"""The two repository checks fail where they must, and pass once the reason or result is written."""

import json
import re
import shutil
import subprocess
from pathlib import Path, PurePosixPath

import pytest
import yaml

from tools.checks.guard import look, problems, read_reasons
from tools.checks.results import all_problems

FIXTURES = Path(__file__).with_name("fixtures")
ROOT = Path(__file__).resolve().parents[2]
# Kept in a file of their own, so that the guard does not count them in this one.
WAYS_TO_SWITCH_OFF = json.loads((FIXTURES / "ways-to-switch-off.json").read_text("utf-8"))
SKIP = "| skip | `server/tests/test_sample.py::test_two` | A reason | S01 | 2026-01-01 |"
REMOVED = (
    "| removed | `apps/mobile/src/sample.test.ts::adds one to %i` | A reason | S01 | 2026-01-01 |"
)


def guard(fixture: str, reasons: str = "") -> list[str]:
    # The fixtures folder is itself left out of a scan, so each tree is looked at from inside.
    return list(problems(look(FIXTURES / "base"), look(FIXTURES / fixture), reasons))


def test_the_guard_finds_every_test() -> None:
    found = look(FIXTURES / "base")
    assert {suite: tests.count for suite, tests in found.items()} == {
        "python": 2,
        "javascript": 2,
        "phone flows": 1,
    }
    assert guard("base") == []


def test_the_flows_of_one_system_are_counted_too(tmp_path: Path) -> None:
    for path in ("e2e/smoke.yaml", "e2e/android/network.yaml", "android/e2e/generated.yaml"):
        flow = tmp_path / "apps/mobile" / path
        flow.parent.mkdir(parents=True, exist_ok=True)
        flow.write_text("appId: org.example.sample\n---\n- launchApp\n", "utf-8")
    assert look(tmp_path)["phone flows"].count == 2


@pytest.mark.parametrize(("fixture", "row"), [("added-skip", SKIP), ("removed-test", REMOVED)])
def test_the_guard_fails_until_the_reason_is_written(fixture: str, row: str) -> None:
    assert len(guard(fixture)) == 1
    assert guard(fixture, row) == []
    assert len(guard(fixture, SKIP if row == REMOVED else REMOVED)) == 1


def test_a_row_without_a_reason_does_not_count() -> None:
    assert read_reasons(SKIP) == [("skip", "server/tests/test_sample.py::test_two")]
    assert read_reasons(SKIP.replace("A reason", " ")) == []


def test_a_skip_needs_its_row_even_before_the_first_green_commit() -> None:
    assert len(list(problems(None, look(FIXTURES / "added-skip"), ""))) == 1


@pytest.mark.parametrize(("name", "text"), WAYS_TO_SWITCH_OFF)
def test_every_way_to_switch_a_test_off_is_seen(tmp_path: Path, name: str, text: str) -> None:
    (tmp_path / name).parent.mkdir(exist_ok=True)
    (tmp_path / name).write_text(text, "utf-8")
    assert len(list(problems(None, look(tmp_path), ""))) == 1


def test_the_results_checker_fails_until_every_result_is_written(tmp_path: Path) -> None:
    docs = tmp_path / "docs"
    shutil.copytree(FIXTURES / "tested-without-results", docs)
    assert list(all_problems(docs)) == ["S01 A2: no result line"]

    stage = docs / "stages/S01-sample.md"
    without = stage.read_text("utf-8")
    line = "- A2 | {} | 5 of 5 | pytest | 0000000 | 1 | 2026-01-01\n"
    stage.write_text(without + line.format("pass"), "utf-8")
    assert list(all_problems(docs)) == []

    stage.write_text(without + line.format("fail"), "utf-8")
    assert len(list(all_problems(docs))) == 1
    stage.write_text(without + "- A2 | pass | | pytest | 0000000 | 1 | 2026-01-01\n", "utf-8")
    assert len(list(all_problems(docs))) == 1

    stage.write_text(without + line.format("open"), "utf-8")
    assert len(list(all_problems(docs))) == 1
    ledger = docs / "PROGRESS.md"
    ledger.write_text(ledger.read_text("utf-8").replace("Nothing.", "S01 A2 waits."), "utf-8")
    assert list(all_problems(docs)) == []


def test_a_status_that_disagrees_with_the_roadmap_fails(tmp_path: Path) -> None:
    docs = tmp_path / "docs"
    shutil.copytree(FIXTURES / "tested-without-results", docs)
    roadmap = docs / "ROADMAP.md"
    roadmap.write_text(roadmap.read_text("utf-8").replace("TESTED", "PLANNED"), "utf-8")
    assert "S01: the stage file says TESTED and ROADMAP says PLANNED" in list(all_problems(docs))


def test_this_repository_passes_the_results_checker() -> None:
    done = subprocess.run([ROOT / "tools/checks/stage-results"], capture_output=True, check=False)
    assert done.returncode == 0, done.stderr.decode()
    assert re.search(rb"has its results", done.stderr)


@pytest.mark.parametrize(
    "changed",
    [
        "apps/mobile/src/i18n/kn.json",
        "data/reference/forms/household.v1.json",
        "data/reference/places/taluk-names.csv",
    ],
)
def test_a_change_of_texts_alone_starts_the_screenshot_matrix(changed: str) -> None:
    workflow = yaml.safe_load((ROOT / ".github/workflows/phone.yml").read_text("utf-8"))
    paths = workflow[True]["push"]["paths"]  # YAML reads the word "on" as true
    assert any(PurePosixPath(changed).full_match(pattern) for pattern in paths)
    steps = workflow["jobs"]["android-emulator"]["steps"]
    scripts = [step.get("with", {}).get("script", "") for step in steps]
    assert sum("tools/phone/screens" in script for script in scripts) == 2
