"""The display of the oldest emulator, beside an emulator that is played."""

import os
import re
import subprocess
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "tools/phone/small-display"
RIGHT = ("Physical size: 640x1280", "Physical density: 320")


def run(folder: Path, word: str) -> subprocess.CompletedProcess[str]:
    given = {name: value for name, value in os.environ.items() if name != "ANDROID_AVD_HOME"}
    given |= {"HOME": str(folder), "PATH": f"{folder}:{os.environ['PATH']}"}
    return subprocess.run([SCRIPT, word], env=given, capture_output=True, text=True, check=False)


def test_the_emulator_is_told_its_display_once(tmp_path: Path) -> None:
    config = tmp_path / ".android/avd/test.avd/config.ini"
    config.parent.mkdir(parents=True)
    config.write_text("hw.lcd.density = 160\nhw.lcd.width=320\nhw.ramSize=2048M\n", "utf-8")
    for _ in range(2):
        assert run(tmp_path, "set").returncode == 0
    assert config.read_text("utf-8").splitlines() == [
        "hw.ramSize=2048M",
        "hw.lcd.width=640",
        "hw.lcd.height=1280",
        "hw.lcd.density=320",
    ]


def test_an_emulator_that_is_not_there_is_told(tmp_path: Path) -> None:
    done = run(tmp_path, "set")
    assert done.returncode == 1
    assert "there is no emulator at " in done.stderr


def check(folder: Path, *says: str) -> subprocess.CompletedProcess[str]:
    """A phone that ends its lines as Android 7 does."""
    size = "\r\n".join(line for line in says if "size" in line)
    density = "\r\n".join(line for line in says if "density" in line)
    adb = folder / "adb"
    adb.write_text(
        f'#!/bin/sh\ncase "$*" in\n*size) echo "{size}" ;;\n*density) echo "{density}" ;;\nesac\n',
        "utf-8",
    )
    adb.chmod(0o755)
    return run(folder, "check")


# A display that was set over the real one, as a run that was cut may have left it, does no harm.
@pytest.mark.parametrize("over", [(), ("Override size: 640x1136", "Override density: 240")])
def test_the_real_display_is_enough(over: tuple[str, ...], tmp_path: Path) -> None:
    done = check(tmp_path, *RIGHT, *over)
    assert (done.returncode, done.stderr) == (0, "")


@pytest.mark.parametrize(
    "says",
    [
        ("Physical size: 320x640", "Physical density: 160", "Override size: 640x1280"),
        ("Physical size: 640x1280", "Physical density: 160", "Override density: 320"),
        ("Physical size: 640x12800", "Physical density: 320"),
        (),
    ],
)
def test_no_other_display_will_do(says: tuple[str, ...], tmp_path: Path) -> None:
    done = check(tmp_path, *says)
    assert done.returncode == 1
    assert "did not start with the display that this job needs" in done.stderr
    assert "It should say " in done.stderr


def test_the_oldest_emulator_gets_it_and_shows_it_before_any_flow() -> None:
    workflow = yaml.safe_load((ROOT / ".github/workflows/phone.yml").read_text("utf-8"))
    steps = workflow["jobs"]["android-emulator"]["steps"]
    [oldest] = [step for step in steps if step.get("with", {}).get("api-level") == 24]
    assert oldest["with"]["pre-emulator-launch-script"] == "tools/phone/small-display set"
    commands = re.findall(r"'([^']+)'", oldest["with"]["script"])
    assert commands[0] == "tools/phone/small-display check"


def test_the_smallest_profile_fits_into_it() -> None:
    cells = (ROOT / "apps/mobile/e2e/screens/cells.ts").read_text("utf-8")
    display = r"small: \{\s+display: \{ width: (\d+), height: (\d+), density: (\d+) \}"
    found = re.search(display, cells)
    assert found is not None
    width, height, density = map(int, found.groups())
    assert (width, density) == (640, 320)
    assert height <= 1280
