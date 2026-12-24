"""The script that takes the network away, on a phone that is played by a file."""

import os
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).with_name("network-flows")

# The played phone keeps its aeroplane mode and the moment of the change in files. What its app
# shows follows the mode after `slow` seconds. `version` 24 obeys root only, as the real one does.
# Nobody can read its screen while Maestro's helper runs.
ADB = """#!/usr/bin/env bash
cd "$PLAYED" || exit 1
echo "$*" >>calls
change() { echo "$1" >mode && date +%s >changed; }
case "$*" in
  *ro.build.version.sdk*) cat version ;;
  *"airplane-mode enable"*) change on ;;
  *"airplane-mode disable"*) change off ;;
  *"su root am broadcast"*"state true"*) change on && echo "Broadcast completed: result=0" ;;
  *"su root am broadcast"*"state false"*) change off && echo "Broadcast completed: result=0" ;;
  *"uiautomator dump"*)
    [[ -e deaf || -e helper ]] && exit 1
    shown=$(cat mode)
    if (($(date +%s) - $(cat changed) < $(cat slow))); then
      if [[ "$shown" == on ]]; then shown=off; else shown=on; fi
    fi
    if [[ "$shown" == on ]]; then
      echo '<node text="Network: off: ok" resource-id="check-network"/>' >window
      echo '<node text="" resource-id="state-offline"/>' >>window
    else
      echo '<node text="Network: on: ok" resource-id="check-network"/>' >window
    fi ;;
  *"pm list packages dev.mobile.maestro") printf 'package:%s\\r\\n' dev.mobile.maestro{,.test} ;;
  *"am force-stop dev.mobile.maestro"*) rm -f helper ;;
  *"rm -f"*) rm -f window ;;
  *cat*) cat window ;;
esac
"""


def play(folder: Path, *, version: int, slow: int) -> subprocess.CompletedProcess[str]:
    """Runs the script; `adb` and Maestro are played."""
    programs = folder / "programs"
    programs.mkdir()
    (programs / "adb").write_text(ADB, "utf-8")
    (programs / "maestro").write_text(
        '#!/bin/sh\ntouch "$PLAYED/helper"\necho "$*" >>"$PLAYED/flows"\n', "utf-8"
    )
    for program in programs.iterdir():
        program.chmod(0o755)
    for name, value in (("version", version), ("slow", slow), ("mode", "off"), ("changed", 0)):
        (folder / name).write_text(f"{value}\n", "utf-8")
    given = {
        **os.environ,
        "PATH": f"{programs}:{os.environ['PATH']}",
        "PLAYED": str(folder),
        "MAESTRO": str(programs / "maestro"),
    }
    command = [str(SCRIPT), "org.example.app", str(folder / "out")]
    return subprocess.run(command, env=given, capture_output=True, text=True, check=False)


@pytest.mark.parametrize("version", [24, 37])
def test_the_app_follows_the_network_on_an_old_and_a_new_phone(
    version: int, tmp_path: Path
) -> None:
    done = play(tmp_path, version=version, slow=0)
    assert done.returncode == 0, done.stderr
    assert done.stdout.count("seen by the look that began after") == 4
    flows = (tmp_path / "flows").read_text("utf-8").splitlines()
    assert [line.rsplit("/", 1)[1] for line in flows] == [
        "network.yaml",
        "gallery.yaml",
        "gallery-offline.yaml",
    ]
    assert (tmp_path / "mode").read_text("utf-8") == "off\n"


def test_an_app_that_takes_longer_than_five_seconds_fails(tmp_path: Path) -> None:
    done = play(tmp_path, version=37, slow=8)
    assert done.returncode == 1
    assert "not within 5 seconds: the network is off" in done.stderr
    # The phone is not left without a network.
    assert (tmp_path / "mode").read_text("utf-8") == "off\n"


def test_a_screen_that_cannot_be_read_is_no_answer(tmp_path: Path) -> None:
    (tmp_path / "deaf").touch()
    done = play(tmp_path, version=37, slow=0)
    assert done.returncode == 1
    assert "not within 5 seconds" in done.stderr


def test_a_phone_that_does_not_answer_is_not_taken_for_an_old_one(tmp_path: Path) -> None:
    adb = tmp_path / "adb"
    adb.write_text("#!/bin/sh\necho 'adb: device offline' >&2\nexit 1\n", "utf-8")
    adb.chmod(0o755)
    done = subprocess.run(
        [SCRIPT.with_name("airplane"), "off"],
        env={**os.environ, "PATH": f"{tmp_path}:{os.environ['PATH']}"},
        check=False, capture_output=True, text=True,
    )  # fmt: skip
    assert done.returncode == 1
    assert "airplane: the phone did not say which Android it has\n" in done.stderr
    assert "syntax error" not in done.stderr
