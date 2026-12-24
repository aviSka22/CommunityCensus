"""What a job's log says of the server after a flow has failed."""

import os
import shutil
import subprocess
from pathlib import Path

import pytest

HERE = Path(__file__).parent
TITLE = "== What the server said last: it writes a line for each question when it has answered it"
ANSWERED = '{"event": "request", "route": "/v1/signin/otp/request", "status": 202, "ms": 801.6}'


def said(folder: Path) -> list[str]:
    done = subprocess.run(
        [HERE / "job-server", "said", folder], check=True, capture_output=True, text=True
    )
    assert done.stderr == ""
    title, *lines = done.stdout.splitlines()
    assert title == TITLE
    return lines


def test_the_end_of_the_servers_log_is_told(tmp_path: Path) -> None:
    log = [f'{{"event": "line {number}"}}' for number in range(60)]
    (tmp_path / "api.log").write_text("\n".join([*log, ANSWERED, ""]), "utf-8")
    assert said(tmp_path) == [*log[-39:], ANSWERED]


def test_no_code_stands_in_it(tmp_path: Path) -> None:
    held = "the code 123456, the number 0900000001 and the ID 4b29dd0136f64"
    (tmp_path / "api.log").write_text(f"{held}\n123456\n", "utf-8")
    assert said(tmp_path) == [held.replace("123456", "(six digits)"), "(six digits)"]


@pytest.mark.parametrize("is_empty", [True, False])
def test_a_server_that_said_nothing_is_told_too(is_empty: bool, tmp_path: Path) -> None:
    if is_empty:
        (tmp_path / "api.log").touch()
    assert said(tmp_path) == ["nothing: it has not run"]


@pytest.mark.parametrize("has_server", [True, False])
def test_it_stands_at_the_end_of_what_an_android_phone_says(
    has_server: bool, tmp_path: Path
) -> None:
    programs = tmp_path / "programs"
    programs.mkdir()
    (programs / "adb").write_text("#!/bin/sh\necho from the phone\n", "utf-8")
    (programs / "adb").chmod(0o755)
    shutil.copy(HERE / "explain-failure", tmp_path)
    (tmp_path / "job-server").symlink_to(HERE / "job-server")
    server = tmp_path / "server"
    server.mkdir()
    (server / "api.log").write_text(f"{ANSWERED}\n", "utf-8")
    done = subprocess.run(
        [tmp_path / "explain-failure", "org.example.app", *([server] if has_server else [])],
        env={**os.environ, "PATH": f"{programs}:{os.environ['PATH']}"},
        check=True, capture_output=True, text=True,
    )  # fmt: skip
    lines = done.stdout.splitlines()
    assert "== Crashes" in lines
    assert (lines[-2:] == [TITLE, ANSWERED]) == has_server
    assert (TITLE in lines) == has_server
