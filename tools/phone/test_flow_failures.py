"""What a job's log says after a flow has failed, and what it must never say."""

import json
import os
import subprocess
from pathlib import Path

import pytest

HERE = Path(__file__).parent

SCREEN = {
    "attributes": {"resource-id": "otp", "text": ""},
    "children": [
        {"attributes": {"bounds": "[0,0][1,1]", "text": ""}},
        {"attributes": {"resource-id": "otp-code", "text": "482913", "bounds": "[0,1][9,9]"}},
        {"attributes": {"accessibilityText": "0912345678"}},
    ],
}


def step(status: str, looked_for: str) -> object:
    """As Maestro writes one: a flow that was called, with what it was given and its steps."""
    typed = {"inputTextCommand": {"text": "482913"}}
    return {
        "command": {
            "runFlowCommand": {
                "commands": [{"defineVariablesCommand": {"env": {"CODE": "482913"}}}, typed],
                "condition": {"visible": {"idRegex": looked_for}},
            }
        },
        "metadata": {
            "status": status,
            "error": {"message": f"{looked_for} is not visible", "hierarchyRoot": SCREEN},
        },
    }


@pytest.fixture
def folder(tmp_path: Path) -> Path:
    runs = tmp_path / "out" / ".maestro" / "tests" / "2026-12-22_200046"
    runs.mkdir(parents=True)
    steps = [step("COMPLETED", "mobile"), step("FAILED", "home")]
    (runs / "commands-(run).json").write_text(json.dumps(steps), "utf-8")
    return tmp_path / "out"


def said(*words: str | Path) -> str:
    done = subprocess.run(
        [HERE / "flow-failures", *words], capture_output=True, text=True, check=True
    )
    return done.stdout


def test_the_failed_step_and_its_screen_are_told_and_no_code(folder: Path) -> None:
    lines = said(folder).splitlines()
    assert lines[0].startswith("== commands-(run).json: ")
    assert '"idRegex": "home"' in lines[0]
    assert "home is not visible" in lines[1]
    assert lines[2:] == ["otp", "otp-code | (six digits) | [0,1][9,9]", "0912345678"]
    assert "482913" not in "\n".join(lines)
    assert "mobile" not in "\n".join(lines)


def test_only_what_was_written_after_a_file_is_told(folder: Path, tmp_path: Path) -> None:
    earlier, later = tmp_path / "earlier", tmp_path / "later"
    earlier.touch()
    later.touch()
    (written,) = folder.rglob("commands*.json")
    os.utime(earlier, ns=(0, written.stat().st_mtime_ns - 1))
    os.utime(later, ns=(0, written.stat().st_mtime_ns + 1))
    assert "home is not visible" in said(folder, earlier)
    assert not said(folder, later)
