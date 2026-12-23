"""The flow of a new version of the form, with a phone and a job server that are played."""

import os
import re
import subprocess
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

FLOW = Path(__file__).resolve().with_name("form-version-flow")
NEW_VERSION = FLOW.parents[2] / "server/tests/forms/fixtures/form-v0002.json"
MEMBERS = ["0900000001", "0900000002", "0900000003"]
IDS = ["id-one", "id-two", "id-three"]
CALL = re.compile(
    r"phone: test .*--debug-output \S+ --env APP_ID=org\.example\.app(.*) \S+/e2e/(\S+)"
)


def play(folder: Path, name: str, *lines: str) -> Path:
    """A program that writes down how it was called, and then does what the lines say."""
    program = folder / name
    program.write_text("\n".join(["#!/usr/bin/env bash", *lines, ""]))
    program.chmod(0o755)
    return program


def short(line: str) -> str:
    """Of a call of Maestro: the flow, and the values that it was given."""
    call = CALL.fullmatch(line)
    return f"{call[2]}{call[1].replace(' --env ', ' ')}" if call else line


def run(folder: Path, *, fails_at: str = "nowhere") -> tuple[int, list[str]]:
    """The exit code, and what the server and the phone were told, in their order."""
    told = folder / "told"
    server = folder / "server"
    server.mkdir()
    (server / "members").write_text("".join(f"{one}\n" for one in MEMBERS))
    (server / "member-ids").write_text("".join(f"{one}\n" for one in IDS))
    job_server = play(
        folder,
        "job-server",
        f'echo "server: $1 ${{*:3}}" >>"{told}"',
        '[[ "$1" != code ]] || echo 123456',
    )
    maestro = play(
        folder, "maestro", f'echo "phone: $*" >>"{told}"', f'[[ "$*" != *"{fails_at}"* ]]'
    )
    # The phone has Maestro's helper.
    play(folder, "adb", "printf 'package:%s\\n' dev.mobile.maestro{,.test}")
    done = subprocess.run(
        [FLOW, "org.example.app", server, folder / "out"],
        env=os.environ
        | {
            "JOB_SERVER": str(job_server),
            "MAESTRO": str(maestro),
            "PATH": f"{folder}:{os.environ['PATH']}",
        },
        capture_output=True,
        text=True,
        check=False,
    )
    return done.returncode, [short(line) for line in told.read_text().splitlines()]


def test_the_test_group_has_it_first_and_the_other_member_when_it_is_published(
    tmp_path: Path,
) -> None:
    code, told = run(tmp_path)
    assert code == 0
    published = told.pop(11)
    assert told == [
        "form-versions/begun.yaml",
        f"server: forms load {NEW_VERSION}",
        "server: forms test-group id-three on",
        "form-versions/holds.yaml NAME=test-group VERSIONS=1 published, 2 testing",
        "form-versions/kept.yaml",
        "parts/sign-in-again.yaml",
        "parts/ask-for-code.yaml MOBILE=0900000002",
        "server: code 2",
        "parts/enter-code.yaml CODE=123456",
        "form-versions/holds.yaml NAME=not-published VERSIONS=1 published",
        "form-versions/holds.yaml NAME=still-not-published VERSIONS=1 published",
        "form-versions/holds.yaml NAME=published VERSIONS=1 published, 2 published",
    ]
    command, starts_at = published.rsplit(" ", 1)
    assert command == "server: forms publish 2 --starts-at"
    ahead = datetime.fromisoformat(starts_at) - datetime.now(UTC)
    assert timedelta(hours=48) < ahead <= timedelta(days=3)


@pytest.mark.parametrize(
    "name", ["test-group", "not-published", "still-not-published", "published"]
)
def test_it_ends_where_the_phone_does_not_hold_what_it_should(tmp_path: Path, name: str) -> None:
    code, told = run(tmp_path, fails_at=f"NAME={name}")
    assert code == 1
    assert told[-1].startswith(f"form-versions/holds.yaml NAME={name} ")


@pytest.mark.parametrize("name", ["begun", "kept"])
def test_it_ends_where_a_form_does_not_keep_its_version(tmp_path: Path, name: str) -> None:
    code, told = run(tmp_path, fails_at=f"form-versions/{name}.yaml")
    assert code == 1
    assert told[-1] == f"form-versions/{name}.yaml"


def test_the_new_version_is_there() -> None:
    assert '"version_no": 2' in NEW_VERSION.read_text()
