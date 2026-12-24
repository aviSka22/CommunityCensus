"""The script of the iPhone job, beside programs that are played."""

import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).with_name("ios-smoke")
PLAYED = """#!/usr/bin/env bash
call="$(basename "$0") $*"
echo "$call" >>"$CALLS"
[[ -z "$FAILS" || "$call" != *"$FAILS"* ]]
"""
TOOLS = ("phone/ios-build", "checks/location-use", "phone/job-server", "phone/maestro",
         "phone/entry-flows", "phone/sync-flows", "phone/sign-in", "phone/form-flows")  # fmt: skip


def play(folder: Path, fails: str = "", *part: str) -> tuple[int, list[str]]:
    """How the job ends when the call that holds these words fails, and the tools that it ran."""
    for name in TOOLS:
        tool = folder / "tools" / name
        tool.parent.mkdir(parents=True, exist_ok=True)
        tool.write_text(PLAYED, "utf-8")
        tool.chmod(0o755)
    shutil.copy(SCRIPT, folder / "tools/phone")
    programs = folder / "programs"
    for place in (programs, folder / "tools/dev", folder / "apps/mobile", folder / "server"):
        place.mkdir(parents=True)
    (programs / "xcrun").write_text(PLAYED, "utf-8")
    (folder / "tools/dev/fetch-tool").write_text("#!/bin/sh\necho true\n", "utf-8")
    for program in (programs / "xcrun", folder / "tools/dev/fetch-tool"):
        program.chmod(0o755)
    (folder / "server/receipt-public.json").write_text("{}", "utf-8")
    calls = folder / "calls"
    done = subprocess.run(
        [folder / "tools/phone/ios-smoke", "iPhone 17", folder / "out", folder / "server", *part],
        env={**os.environ, "PATH": f"{programs}:{os.environ['PATH']}", "HOME": str(folder),
             "CALLS": str(calls), "FAILS": fails},
        check=False, capture_output=True, text=True,
    )  # fmt: skip
    ran = [line for line in calls.read_text("utf-8").splitlines() if not line.startswith("xcrun")]
    is_built = fails not in ("ios-build", "location-use")
    is_explained = done.returncode != 0 and is_built
    assert ("== On the screen" in done.stdout) == is_explained
    # What the server has to say of it, while its log is there. It explains, and is no flow.
    said = f"job-server said {folder / 'server'}"
    assert ran.count(said) == is_explained
    ran = [line for line in ran if line != said]
    assert ran[-1].startswith("job-server stop") or fails in ran[-1]
    return done.returncode, [line.split()[0] for line in ran if not line.startswith("job-server")]


def test_every_flow_runs_in_a_job_that_ends_well(tmp_path: Path) -> None:
    status, ran = play(tmp_path)
    assert status == 0
    flows = ["maestro", "maestro", "entry-flows", "maestro", "sync-flows", "maestro"]
    assert ran == ["ios-build", "location-use", *flows]


def test_the_form_has_a_job_of_its_own(tmp_path: Path) -> None:
    built = ["ios-build", "location-use"]
    assert play(tmp_path, "", "form") == (0, [*built, "maestro", "sign-in", "form-flows"])


def test_the_kills_have_a_job_of_their_own(tmp_path: Path) -> None:
    built = ["ios-build", "location-use"]
    assert play(tmp_path, "", "kills") == (0, [*built, "maestro", "sync-flows"])


@pytest.mark.parametrize(
    ("part", "first_check"),
    [
        ("flows", r"maestro .* e2e/smoke\.yaml e2e/ios/gallery\.yaml"),
        ("form", "sign-in .*"),
        ("kills", "sync-flows .* --iphone iPhone 17 kill-during-request kill-during-receipt-write"),
    ],
)
def test_the_simulator_is_prepared_for_links_before_any_flow_checks_the_app(
    part: str, first_check: str, tmp_path: Path
) -> None:
    play(tmp_path, "", part)
    calls = (tmp_path / "calls").read_text("utf-8").splitlines()
    installed = next(at for at, call in enumerate(calls) if call.startswith("xcrun simctl install"))
    assert calls[installed + 1].endswith(" e2e/ios/first-link.yaml")
    assert re.fullmatch(first_check, calls[installed + 2])


@pytest.mark.parametrize(
    ("fails", "last", "part"),
    [
        ("ios-build", "ios-build", "flows"),
        ("location-use", "location-use", "flows"),
        ("e2e/ios/first-link.yaml", "maestro", "flows"),
        ("e2e/smoke.yaml", "maestro", "flows"),
        ("entry-flows", "entry-flows", "flows"),
        ("e2e/ios/reinstalled.yaml", "maestro", "flows"),
        ("sync-flows", "sync-flows", "flows"),
        ("e2e/ios/measured.yaml", "maestro", "flows"),
        ("e2e/ios/first-link.yaml", "maestro", "form"),
        ("sign-in", "sign-in", "form"),
        ("form-flows", "form-flows", "form"),
        ("e2e/ios/first-link.yaml", "maestro", "kills"),
        ("sync-flows", "sync-flows", "kills"),
    ],
)
def test_the_job_ends_at_the_first_flow_that_fails(
    fails: str, last: str, part: str, tmp_path: Path
) -> None:
    status, ran = play(tmp_path, fails, part)
    assert status != 0
    assert ran[-1] == last
