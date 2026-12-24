"""The commands of the oldest emulator's job, in their order, beside programs that are played."""

import os
import shutil
import subprocess
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
APP = "org.example.communitycensus.preview"
PLAYED = """#!/usr/bin/env bash
call="$(basename "$0") $*"
echo "$call" >>"$CALLS"
[[ -z "$FAILS" || "$call" != "$FAILS "* ]]
"""
TOOLS = ("small-display", "android-smoke", "sign-in", "form-flows", "sync-flows", "screens",
         "keyboard-flow", "kept-build")  # fmt: skip
SMOKE = "android-smoke out/android out/server"
LATER = [
    f"form-flows {APP} out/android/form enrol-five-small",
    f"sync-flows {APP} out/server out/android/sync",
    f"screens small {APP} out/screens",
    f"keyboard-flow {APP} out/screens/keyboard",
    "kept-build phase-1 out/kept",
]


def run(folder: Path, fails: str = "") -> tuple[subprocess.CompletedProcess[str], list[str]]:
    """The job's script, and every call when this program fails."""
    workflow = yaml.safe_load((ROOT / ".github/workflows/phone.yml").read_text("utf-8"))
    steps = workflow["jobs"]["android-emulator"]["steps"]
    [oldest] = [step for step in steps if step.get("with", {}).get("api-level") == 24]
    # Each line of it would be a shell of its own.
    [script] = oldest["with"]["script"].splitlines()
    tools = folder / "tools/phone"
    tools.mkdir(parents=True)
    (folder / "programs").mkdir()
    for program in (folder / "programs/adb", *(tools / name for name in TOOLS)):
        program.write_text(PLAYED, "utf-8")
        program.chmod(0o755)
    shutil.copy(ROOT / "tools/phone/each", tools)
    calls = folder / "calls"
    done = subprocess.run(
        ["sh", "-c", script], cwd=folder,
        env={**os.environ, "PATH": f"{folder / 'programs'}:{os.environ['PATH']}",
             "CALLS": str(calls), "FAILS": fails},
        check=False, capture_output=True, text=True,
    )  # fmt: skip
    return done, calls.read_text("utf-8").splitlines()


def test_a_smoke_that_passed_needs_no_other_sign_in(tmp_path: Path) -> None:
    done, calls = run(tmp_path)
    assert done.returncode == 0
    assert calls == ["small-display check", SMOKE, *LATER]


def test_after_a_smoke_that_failed_the_form_has_its_member(tmp_path: Path) -> None:
    done, calls = run(tmp_path, "android-smoke")
    # The member does not make up for the smoke.
    assert done.returncode == 1
    assert "FAILED: tools/phone/android-smoke" in done.stdout
    assert calls == [
        "small-display check",
        SMOKE,
        "adb reverse tcp:8443 tcp:8443",
        f"sign-in {APP} out/server out/android/maestro",
        *LATER,
    ]


def test_another_display_fails_the_job(tmp_path: Path) -> None:
    done, _ = run(tmp_path, "small-display")
    assert done.returncode == 1
    assert "FAILED: tools/phone/small-display check" in done.stdout
