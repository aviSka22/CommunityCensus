"""One member signs in and the server goes away, beside programs that are played."""

import os
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).with_name("sign-in")
PLAYED = """#!/usr/bin/env bash
call="$(basename "$0") $*"
echo "$call" >>"$CALLS"
[[ "$call" != "job-server code"* ]] || echo 123456
[[ -z "$FAILS" || "$call" != *"$FAILS"* ]]
"""
APP = "org.example.communitycensus.preview"


def play(folder: Path, fails: str = "", system: str = "Linux") -> tuple[int, list[str]]:
    """How the script ends when the call that holds these words fails, and every call."""
    tools = folder / "tools/phone"
    for place in (tools, folder / "programs", folder / "server"):
        place.mkdir(parents=True)
    played = [tools / name for name in ("explain-failure", "maestro", "job-server")]
    for program in played:
        program.write_text(PLAYED, "utf-8")
    uname = folder / "programs/uname"
    uname.write_text(f"#!/bin/sh\necho {system}\n", "utf-8")
    for program in (*played, uname):
        program.chmod(0o755)
    (folder / "server/members").write_text("0900000001\n0900000002\n", "utf-8")
    shutil.copy(SCRIPT, tools)
    calls = folder / "calls"
    done = subprocess.run(
        [tools / "sign-in", APP, folder / "server", folder / "maestro"],
        env={**os.environ, "PATH": f"{folder / 'programs'}:{os.environ['PATH']}",
             "CALLS": str(calls), "FAILS": fails},
        check=False, capture_output=True,
    )  # fmt: skip
    ran = calls.read_text("utf-8").replace(f"{folder}/", "")
    return done.returncode, ran.replace(f"maestro --env APP_ID={APP} ", "").splitlines()


def test_a_member_is_signed_in_and_the_server_is_away(tmp_path: Path) -> None:
    assert play(tmp_path) == (
        0,
        [
            "job-server start server",
            "maestro --env MOBILE=0900000001 apps/mobile/e2e/parts/new-member.yaml",
            "job-server code server 1",
            "maestro --env CODE=123456 apps/mobile/e2e/parts/enter-code.yaml",
            "job-server stop server",
        ],
    )


# On a Mac ios-smoke explains what fails: it runs this one.
@pytest.mark.parametrize("system", ["Linux", "Darwin"])
@pytest.mark.parametrize("fails", ["new-member.yaml", "job-server code", "CODE="])
def test_it_ends_where_the_member_does_not_get_in(fails: str, system: str, tmp_path: Path) -> None:
    status, calls = play(tmp_path, fails, system)
    assert status != 0
    own = [call for call in calls if not call.startswith("explain-failure")]
    assert fails in own[-2]
    assert own[-1] == "job-server stop server"
    assert (f"explain-failure {APP} server" in calls) == (system == "Linux")
