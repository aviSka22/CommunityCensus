"""The check of the keyboard, with a phone and a Maestro that are played."""

import os
import subprocess
from pathlib import Path
from typing import NamedTuple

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
KEYBOARD_ASKED = "dumpsys input_method"
LIST = "/data/local/tmp/window.xml"
LOOK = [f"rm -f {LIST}", f"uiautomator dump {LIST}", f"cat {LIST}"]


def screen(question: str, line: str, page_ends_at: int) -> str:
    """As the phone lists it, with what is wrong further down too, which is out of sight there."""
    end = page_ends_at
    return f"""<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">
<node text="" resource-id="step-household" scrollable="false" bounds="[0,0][640,1136]">
<node text="" resource-id="" scrollable="true" bounds="[0,160][640,{end}]">
<node text="More &gt; 1" resource-id="" bounds="[32,192][608,240]" />
<node text="It is wrong." resource-id="question-error" bounds="{line}" />
<node text="" resource-id="field-{question}" bounds="[32,300][608,{end}]" />
<node text="It is missing." resource-id="question-error" bounds="[96,1300][608,{end}]" />
<node text="" resource-id="field-q002" bounds="[32,1360][608,{end}]" />
</node><node text="Next" resource-id="next" bounds="[32,{end + 24}][608,{end + 120}]" />
</node></hierarchy>"""


# Where the page ends that is in sight above Next: over the open keyboard, and without it.
LOW, HIGH = 328, 990


class Shown(NamedTuple):
    """What the phone shows after a flow."""

    keyboard: bool
    screen: str = ""


RIGHT = {
    "elsewhere": Shown(keyboard=True),
    "elsewhere next": Shown(False, screen("sub_community", "[96,256][608,304]", HIGH)),
    "here": Shown(keyboard=True),
    "here next": Shown(True, screen("mobile", "[96,176][608,272]", LOW)),
}


def play(folder: Path, name: str, *lines: str) -> Path:
    """A program that writes down how it was called, and then does what the lines say."""
    program = folder / name
    program.write_text("\n".join(["#!/usr/bin/env bash", *lines, ""]))
    program.chmod(0o755)
    return program


def run(
    folder: Path, wrong: dict[str, Shown] | None = None, *, fails_at: str = ""
) -> tuple[subprocess.CompletedProcess[str], list[str]]:
    """How it ended, and what the phone and Maestro were told."""
    told, now = folder / "told", folder / "now"
    for flow, shown in (RIGHT | (wrong or {})).items():
        (folder / f"{flow}.keyboard").write_text(f"mInputShown={str(shown.keyboard).lower()}\n")
        (folder / f"{flow}.screen").write_text(shown.screen)
    play(
        folder,
        "adb",
        f'shift; echo "$*" >>"{told}"',
        'case "$*" in',
        f'  "{KEYBOARD_ASKED}") cat "{folder}/$(cat "{now}").keyboard" ;;',
        f'  "cat {LIST}") cat "{folder}/$(cat "{now}").screen" ;;',
        '  *) echo "package:dev.mobile.maestro package:dev.mobile.maestro.test" ;;',
        "esac",
    )
    maestro = play(
        folder,
        "maestro",
        'flow="$(basename "${!#}" .yaml)"',
        f'[[ "$flow" != next ]] || flow="$(cat "{now}") next"',
        f'echo "$flow" >"{now}"; echo "$flow" >>"{told}"',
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
    return done, told.read_text().splitlines()


def test_next_is_tapped_while_the_keyboard_is_open_and_leads_to_what_is_wrong(
    tmp_path: Path,
) -> None:
    done, told = run(tmp_path)
    assert done.returncode == 0, done.stderr
    assert told == [
        "wm size 640x1136",
        "wm density 320",
        *[
            line
            for flow in ("elsewhere", "here")
            for line in (
                *[HELPER_ASKED, flow, HELPER_STOPPED, PICTURE, KEYBOARD_ASKED],
                *[HELPER_ASKED, f"{flow} next", HELPER_STOPPED, PICTURE, *LOOK, KEYBOARD_ASKED],
            )
        ],
        *RESET,
    ]
    assert done.stdout.count("stands whole in sight") == 2
    pictures = sorted((tmp_path / "out").glob("*.png"))
    assert [picture.stem for picture in pictures] == [
        f"keyboard-{flow}-{shown}" for flow in ("elsewhere", "here") for shown in ("next", "open")
    ]
    assert all(picture.read_text() for picture in pictures)


IS_CLOSED = "the phone does not say mInputShown=true"
CUT = "is not whole in sight"


@pytest.mark.parametrize(
    ("flow", "shown", "says"),
    [
        ("elsewhere", Shown(keyboard=False), IS_CLOSED),
        ("here", Shown(keyboard=False), IS_CLOSED),
        # Maestro takes each of these lines for one that is there.
        ("here next", Shown(True, screen("mobile", "[96,280][608,328]", LOW)), CUT),
        ("here next", Shown(True, screen("mobile", "[96,160][608,190]", LOW)), CUT),
        ("here next", Shown(True, screen("mobile", "[96,400][608,328]", LOW)), CUT),
        ("elsewhere next", Shown(False, screen("sub_community", "[0,0][0,0]", HIGH)), CUT),
        ("elsewhere next", RIGHT["here next"], "not at sub_community"),
        ("here next", RIGHT["elsewhere next"], "not at mobile"),
        ("elsewhere next", Shown(False, "<hierarchy></hierarchy>"), "nowhere"),
        ("elsewhere next", Shown(keyboard=False), "nowhere"),
        (
            "elsewhere next",
            RIGHT["elsewhere next"]._replace(keyboard=True),
            "the phone does not say mInputShown=false",
        ),
        ("here next", RIGHT["here next"]._replace(keyboard=False), IS_CLOSED),
    ],
)
def test_it_fails_where_a_member_would_not_see_it(
    tmp_path: Path, flow: str, shown: Shown, says: str
) -> None:
    done, told = run(tmp_path, {flow: shown})
    assert done.returncode == 1
    assert says in done.stderr
    assert told.count(EXPLAINED) == 1
    assert [line for line in told if line in RIGHT][-1] == flow
    assert told[-2:] == RESET


@pytest.mark.parametrize("flow", ["here", "elsewhere next"])
def test_it_fails_with_a_flow_says_why_and_leaves_the_phone_as_it_was(
    tmp_path: Path, flow: str
) -> None:
    done, told = run(tmp_path, fails_at=flow)
    assert done.returncode == 1
    assert told[told.index(flow) + 1 :][:3] == [HELPER_STOPPED, PICTURE, EXPLAINED]
    assert told.count(EXPLAINED) == 1
    assert told[-2:] == RESET
