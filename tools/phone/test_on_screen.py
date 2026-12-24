"""What a job's log says of the screen of an Android phone, with a phone that is played."""

import os
import subprocess
from pathlib import Path

import pytest

ON_SCREEN = Path(__file__).with_name("on-screen")
ROWS = "\n".join(
    f'<node resource-id="choice-{at}" bounds="[0,{at}][640,{at + 9}]" />' for at in range(90)
)
LISTED = f"""<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">
<node text="" resource-id="" bounds="[0,0][640,1136]">
<node text="" resource-id="otp" bounds="[0,96][640,1136]">
<node text="482913" resource-id="otp-code" bounds="[32,160][608,276]" />
<node text="Wrong &amp; &quot;late&quot;" resource-id="" bounds="[32,300][608,280]" />
<node text="" resource-id="next" content-desc="Next" bounds="[32,1018][608,1112]" />
<node text="" resource-id="" bounds="[0,0][9,9]" />
</node>{ROWS}</node></hierarchy>"""


def said(folder: Path, *answers: str) -> list[str]:
    """What the log gets when the phone answers so, one time after the other."""
    for number, answer in enumerate(answers):
        (folder / f"{number}.xml").write_text(answer)
    phone = folder / "adb"
    phone.write_text(
        f"""#!/usr/bin/env bash
cd "{folder}"
[[ "$*" != *uiautomator* ]] || echo >>looks
[[ "$*" != *cat* ]] || cat "$(($(wc -l <looks) - 1)).xml"
"""
    )
    phone.chmod(0o755)
    environment = os.environ | {"PATH": f"{folder}:{os.environ['PATH']}"}
    done = subprocess.run([ON_SCREEN], env=environment, capture_output=True, text=True, check=True)
    return done.stdout.splitlines()


def test_every_part_is_told_with_its_bounds_and_no_code(tmp_path: Path) -> None:
    lines = said(tmp_path, LISTED)
    assert lines[:5] == [
        "otp | [0,96][640,1136]",
        "otp-code | (six digits) | [32,160][608,276]",
        'Wrong & "late" | [32,300][608,280], out of sight',
        "next | Next | [32,1018][608,1112]",
        "choice-0 | [0,0][640,9]",
    ]
    assert len(lines) == 80


@pytest.mark.parametrize("answer", ["", "ERROR: could not get idle state.\n"])
def test_a_phone_that_gives_no_list_is_asked_again(tmp_path: Path, answer: str) -> None:
    # The second list is cut off after its third part.
    cut_off = LISTED[: LISTED.index('<node text="482913"')]
    assert said(tmp_path, answer, cut_off) == ["otp | [0,96][640,1136]"]


def test_a_phone_that_never_gives_one_is_told(tmp_path: Path) -> None:
    assert said(tmp_path, "", "", "") == ["nothing"]
