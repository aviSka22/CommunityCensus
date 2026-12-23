"""The check of the keyboard, with a phone and a Maestro that are played."""

import os
import subprocess
from pathlib import Path

import pytest

KEYBOARD_FLOW = Path(__file__).with_name("keyboard-flow")
RESET = ["wm size reset", "wm density reset"]
# What explain-failure asks first, while the screen still has the small size.
EXPLAINED = "dumpsys window windows"
# Before every run of Maestro (tools/phone/maestro): the phone has it.
HELPER_ASKED = "pm list packages dev.mobile.maestro"
# After every run, or nothing else could read the screen.
HELPER_STOPPED = "am force-stop dev.mobile.maestro"
# After every flow, also after one that failed: the job prints it in its log.
PICTURE = "screencap -p"


def play(folder: Path, name: str, *lines: str) -> Path:
    """A program that writes down how it was called, and then does what the lines say."""
    program = folder / name
    program.write_text("\n".join(["#!/usr/bin/env bash", *lines, ""]))
    program.chmod(0o755)
    return program


def run(folder: Path, *, shown: str = "true", fails_at: str = "") -> tuple[int, list[str]]:
    """The exit code, and what the phone and Maestro were told."""
    told = folder / "told"
    play(
        folder,
        "adb",
        f'shift; echo "$*" >>"{told}"',
        f'echo "mInputShown={shown} package:dev.mobile.maestro package:dev.mobile.maestro.test"',
    )
    maestro = play(
        folder,
        "maestro",
        'flow="$(basename "${!#}" .yaml)"',
        'for one in "$@"; do [[ "$one" != CODE=* && "$one" != TEXT=* ]] || flow+=" $one"; done',
        f'echo "$flow" >>"{told}"',
        f'[[ "$flow" != "{fails_at}" ]]',
    )
    environment = os.environ | {
        "PATH": f"{folder}:{os.environ['PATH']}",
        "MAESTRO": str(maestro),
    }
    done = subprocess.run(
        [KEYBOARD_FLOW, "org.example.app", folder / "out"],
        env=environment,
        capture_output=True,
        text=True,
        check=False,
    )
    return done.returncode, told.read_text().splitlines()


def test_each_question_is_typed_into_and_next_is_tapped_while_the_keyboard_is_open(
    tmp_path: Path,
) -> None:
    code, told = run(tmp_path)
    assert code == 0
    assert told == [
        "wm size 640x1136",
        "wm density 320",
        *[
            line
            for question in ("CODE=head_name TEXT=Sample", "CODE=mobile TEXT=01234")
            for flow in ("open", "next")
            for line in (
                HELPER_ASKED,
                f"{flow} {question}",
                HELPER_STOPPED,
                PICTURE,
                "dumpsys input_method",
            )
        ],
        *RESET,
    ]
    pictures = sorted((tmp_path / "out").glob("*.png"))
    assert [picture.stem for picture in pictures] == [
        f"keyboard-{question}-{flow}"
        for question in ("head_name", "mobile")
        for flow in ("next", "open")
    ]
    assert all(picture.read_text() for picture in pictures)


def test_it_fails_where_no_keyboard_is_open(tmp_path: Path) -> None:
    code, told = run(tmp_path, shown="false")
    assert code == 1
    flow = "open CODE=head_name TEXT=Sample"
    asked = [HELPER_ASKED, flow, HELPER_STOPPED, PICTURE, "dumpsys input_method"]
    assert told[2:8] == [*asked, EXPLAINED]
    assert told.count(EXPLAINED) == 1
    assert told[-2:] == RESET


@pytest.mark.parametrize("flow", ["open CODE=mobile TEXT=01234", "next CODE=head_name TEXT=Sample"])
def test_it_fails_with_a_flow_says_why_and_leaves_the_phone_as_it_was(
    tmp_path: Path, flow: str
) -> None:
    code, told = run(tmp_path, fails_at=flow)
    assert code == 1
    assert told[told.index(flow) + 1 :][:3] == [HELPER_STOPPED, PICTURE, EXPLAINED]
    assert told.count(EXPLAINED) == 1
    assert told[-2:] == RESET
