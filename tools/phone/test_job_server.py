"""The certificate of a job's server, the clock that phones hear, and what its log says after a flow
has failed."""

import json
import os
import shutil
import subprocess
import time
from pathlib import Path

import pytest

HERE = Path(__file__).parent
TITLE = "== What the server said last: it writes a line for each question when it has answered it"
ANSWERED = '{"event": "request", "route": "/v1/signin/otp/request", "status": 202, "ms": 801.6}'


def is_good(folder: Path, days: int) -> bool:
    """To a phone that trusts the authority, and whose clock is so many days from the right one."""
    then = int(time.time()) + days * 24 * 60 * 60
    trusted = ["-CAfile", str(folder / "authority.pem"), "-verify_hostname", "localhost"]
    done = subprocess.run(
        ["openssl", "verify", "-attime", str(then), *trusted, folder / "certificate.pem"],
        check=False,
        capture_output=True,
    )
    return done.returncode == 0


@pytest.mark.parametrize("which", [[], ["kept"]])
def test_only_a_date_that_is_years_off_makes_the_certificate_look_wrong(
    which: list[str], tmp_path: Path
) -> None:
    """The jumps of the flow `clock-jump`: a day back, thirty on, and three years back (S16)."""
    subprocess.run([HERE / "job-server", "authority", tmp_path, *which], check=True)
    assert [is_good(tmp_path, days) for days in (-1, 0, 30)] == [True, True, True]
    assert [is_good(tmp_path, days) for days in (-3 * 365, 3 * 365)] == [False, False]
    # What signs for the authority is gone: nobody makes a second one that the app would trust.
    assert sorted(file.name for file in tmp_path.iterdir()) == [
        "authority.pem",
        "certificate.pem",
        "keys",
        "openssl.cnf",
        "receipt-public.json",
        "receipt.key",
    ]


@pytest.mark.parametrize(
    ("days", "switches"),
    [("7", [{"name": "server_time_offset_days", "count": 1000, "days": 7}]), ("0", [])],
)
def test_the_clock_that_phones_hear_is_one_switch_of_the_server(
    days: str, switches: list[object], tmp_path: Path
) -> None:
    """For the flow `secure-and-trim`, in which seven days go by (S17)."""
    curl = tmp_path / "curl"
    curl.write_text(f'#!/bin/sh\nprintf "%s\\n" "$@" >{tmp_path}/asked\n', "utf-8")
    curl.chmod(0o755)
    path = f"{tmp_path}:{os.environ['PATH']}"
    subprocess.run(
        [HERE / "job-server", "ahead", tmp_path / "server", days],
        env={**os.environ, "PATH": path, "JOB_SERVER_PORT": "8444"},
        check=True,
    )
    asked = (tmp_path / "asked").read_text("utf-8").splitlines()
    assert asked[-1] == "https://localhost:8444/v1/test/faults"
    assert json.loads(asked[asked.index("--data") + 1]) == {"switches": switches}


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
