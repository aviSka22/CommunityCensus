"""The flow of an update of the places, with a phone and a job server that are played."""

import csv
import io
import os
import re
import subprocess
from pathlib import Path

import pytest

from tools.synthetic.place_list import ROOT, next_place_list, place_list

FLOW = Path(__file__).with_name("place-update-flow")
E2E = ROOT / "apps/mobile/e2e"
CALL = re.compile(
    r"phone: test .*--debug-output \S+ --env APP_ID=org\.example\.app(.*) \S+/e2e/(\S+)"
)

# A name that is typed into the list, and what is then found.
TYPED = re.compile(r"inputText: (\S+)\n- extendedWaitUntil:\n    visible:\n      id: '(\S+)'")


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
    fails = f'[[ "$*" != *{fails_at}* ]]'
    job_server = play(folder, "job-server", f'echo "server: $1 ${{*:3}}" >>"{told}"', fails)
    maestro = play(folder, "maestro", f'echo "phone: $*" >>"{told}"', fails)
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


def test_the_server_gets_the_next_list_and_one_opening_brings_it(tmp_path: Path) -> None:
    code, told = run(tmp_path)
    assert code == 0
    next_places = tmp_path / "server/next-places"
    assert told == [
        "places/begun.yaml",
        f"server: places synthetic-1 --folder {next_places}",
        "places/held.yaml VERSION=2",
        "places/changed.yaml",
    ]
    assert (next_places / "lower/synthetic-1.csv").read_text("utf-8") == next_place_list(2)


@pytest.mark.parametrize("name", ["begun", "synthetic-1", "held", "changed"])
def test_it_ends_at_the_first_step_that_fails(tmp_path: Path, name: str) -> None:
    code, told = run(tmp_path, fails_at=name)
    assert code != 0
    assert name in told[-1]


def rows_of(text: str) -> dict[str, dict[str, str]]:
    return {row["area_id"]: row for row in csv.DictReader(io.StringIO(text))}


def test_the_flows_name_the_villages_that_the_next_list_changes() -> None:
    before, after = rows_of(place_list()), rows_of(next_place_list(2))
    retired, renamed, new = (id_ for id_, row in after.items() if row["changed_in"] == "2")
    assert after[retired]["status"] == "retired"
    assert new not in before

    begun = (E2E / "places/begun.yaml").read_text("utf-8")
    assert f"TYPED: {before[retired]['name_en']}\n      VILLAGE: {retired}\n" in begun
    seen = (E2E / "places/changed.yaml").read_text("utf-8")
    assert TYPED.findall(seen) == [
        (before[retired]["name_en"], "picker-nothing"),
        (after[renamed]["name_en"], f"choice-{renamed}"),
        (before[renamed]["name_en"], "picker-nothing"),
        (after[new]["name_en"], f"choice-{new}"),
    ]
    for row in (before[retired], after[new]):
        assert f"{row['name_en']}|{row['name_kn']}" in seen
