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


def step(number: int, status: str, looked_for: str) -> object:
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
            "sequenceNumber": number,
            "error": {"message": f"{looked_for} is not visible"},
        },
    }


@pytest.fixture
def folder(tmp_path: Path) -> Path:
    run = tmp_path / "out" / ".maestro" / "tests" / "2026-12-22_200046" / "sign-in"
    screens = run / "screen-hierarchy"
    screens.mkdir(parents=True)
    # One that failed and may, one that failed, and the flow that had called it.
    steps = [step(0, "WARNED", "mobile"), step(1, "FAILED", "home"), step(11, "FAILED", "all")]
    (run / "commands.json").write_text(json.dumps(steps), "utf-8")
    other = {"attributes": {"resource-id": "mobile"}}
    for number, screen in (("001", other), ("002", SCREEN)):
        file = screens / f"step-{number}-assertCondition-home.json"
        file.write_text(json.dumps(screen), "utf-8")
    return tmp_path / "out"


def said(*words: str | Path) -> str:
    done = subprocess.run(
        [HERE / "flow-failures", *words], capture_output=True, text=True, check=True
    )
    return done.stdout


def test_the_failed_step_and_its_screen_are_told_and_no_code(folder: Path) -> None:
    lines = said(folder).splitlines()
    assert lines[0].startswith("== sign-in: ")
    assert '"idRegex": "home"' in lines[0]
    assert "home is not visible" in lines[1]
    assert lines[2] == "-- On the screen when step-002 of sign-in failed"
    assert lines[3:6] == ["otp", "otp-code | (six digits) | [0,1][9,9]", "0912345678"]
    assert "all is not visible" in lines[-1]
    assert len(lines) == 8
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


def part(name: str, bounds: str, *children: object, **words: str) -> object:
    given = {"resource-id": name, "text": "", "accessibilityText": "", "bounds": bounds}
    return {"attributes": given | words, "children": list(children)}


def test_the_keyboard_is_one_line_and_the_bar_none(tmp_path: Path) -> None:
    keys = "com.google.android.inputmethod.latin:id"
    system = "com.android.systemui:id"
    # As on the newest Android at 320 by 568: every window, and the one in front last.
    windows = [
        part(
            f"{system}/status_bar", "[0,0][640,48]",
            part(f"{system}/clock", "[8,0][67,48]", text="3:39"),
        ),
        part(
            "", "[0,48][640,1136]",
            part("android:id/content", "[0,48][640,1136]"),
            part(f"{keys}/access_points", "[4,570][88,646]", accessibilityText="Open menu"),
            part("", "[88,570][236,646]", text="Sample"),
            *[part(f"{keys}/D{at}", f"[{at},662][{at + 1},758]", text="q") for at in range(90)],
            part(f"{keys}/space", "[160,950][480,1040]", accessibilityText="Space"),
        ),
        part(
            "", "[0,0][640,1136]",
            part("org.example.app:id/action_bar_root", "[0,0][640,1136]"),
            part("question-error", "[96,256][608,304]", text="Give an answer."),
            part("field-mobile", "[32,360][608,328]"),
        ),
    ]  # fmt: skip
    screens = tmp_path / "next" / "screen-hierarchy"
    screens.mkdir(parents=True)
    (tmp_path / "next" / "commands.json").write_text(json.dumps([step(4, "FAILED", "home")]))
    listed = {"attributes": {}, "children": [{"attributes": {}, "children": windows}]}
    (screens / "step-005-assertCondition-home.json").write_text(json.dumps(listed), "utf-8")
    assert said(tmp_path).splitlines()[3:] == [
        "(the keyboard) | [0,570][480,1040]",
        "org.example.app:id/action_bar_root | [0,0][640,1136]",
        "question-error | Give an answer. | [96,256][608,304]",
        "field-mobile | [32,360][608,328], out of sight",
    ]
