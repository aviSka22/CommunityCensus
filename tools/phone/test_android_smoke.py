"""The first script of every Android job, beside programs that are played."""

import os
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).with_name("android-smoke")
PLAYED = """#!/usr/bin/env bash
call="$(basename "$0") $*"
echo "$call" >>"$CALLS"
case "$call" in
  "adb shell pm list packages org.example.communitycensus") printf 'package:%s\\r\\n' \
    org.example.communitycensus.dev org.example.communitycensus.preview ;;
  "adb shell pm list packages com.google"*) printf '%s\\r\\n' "$INSTALLED" ;;
esac
[[ -z "$FAILS" || "$call" != *"$FAILS"* ]]
"""
TOOLS = ("explain-failure", "maestro", "network-flows", "job-server", "entry-flows",
         "form-version-flow", "place-update-flow", "member-files")  # fmt: skip
MESSENGER = "com.google.android.apps.messaging"
DISABLED = f"adb shell pm disable-user --user 0 {MESSENGER}"


def play(folder: Path, fails: str = "", installed: str = "") -> tuple[int, list[str]]:
    """How the script ends when the call that holds these words fails, and every call."""
    tools = folder / "tools/phone"
    for place in (tools, folder / "programs", folder / "apps/mobile", folder / "server"):
        place.mkdir(parents=True)
    for program in (folder / "programs/adb", *(tools / name for name in TOOLS)):
        program.write_text(PLAYED, "utf-8")
        program.chmod(0o755)
    shutil.copy(SCRIPT, tools)
    calls = folder / "calls"
    done = subprocess.run(
        [tools / "android-smoke", folder / "server", folder / "server"],
        env={**os.environ, "PATH": f"{folder / 'programs'}:{os.environ['PATH']}",
             "CALLS": str(calls), "FAILS": fails, "INSTALLED": installed},
        check=False, capture_output=True,
    )  # fmt: skip
    return done.returncode, calls.read_text("utf-8").splitlines()


def test_the_images_messenger_is_away_before_the_first_flow(tmp_path: Path) -> None:
    status, calls = play(tmp_path, installed=f"package:{MESSENGER}")
    assert status == 0
    first = next(at for at, call in enumerate(calls) if call.startswith("maestro"))
    assert DISABLED in calls[:first]


def test_an_image_without_it_is_as_good(tmp_path: Path) -> None:
    status, calls = play(tmp_path, installed=f"package:{MESSENGER}.other")
    assert status == 0
    assert not [call for call in calls if "disable" in call]


@pytest.mark.parametrize(
    "fails",
    ["smoke.yaml", "network-flows", "entry-flows", "form-version-flow", "place-update-flow",
     "member-files"],
)  # fmt: skip
def test_it_ends_at_the_first_flow_that_fails(fails: str, tmp_path: Path) -> None:
    status, calls = play(tmp_path, fails)
    assert status != 0
    own = [call for call in calls if not call.startswith(("explain-failure", "job-server stop"))]
    assert fails in own[-1]
    assert f"explain-failure org.example.communitycensus.preview {tmp_path / 'server'}" in calls
