"""The one command that runs flows, with a Maestro that is played: one that never speaks as well."""

import json
import os
import subprocess
from pathlib import Path
from threading import Event

import pytest

COMMAND = Path(__file__).parent / "maestro"

# Counts its starts in $FOLDER/starts, notes what it was given, and behaves as $PLAYS says.
PLAYED = """#!/usr/bin/env bash
echo "$*" >>"$FOLDER/starts"
starts="$(wc -l <"$FOLDER/starts")"
hang() { sleep 1000 & echo "$!" >>"$FOLDER/children"; wait; }
mkdir -p "$4/.maestro/tests/$starts"
echo "typed 482913 for the 0912345678" >"$4/.maestro/tests/$starts/maestro.log"
case "$PLAYS" in
  silent) hang ;;
  "speaks the second time") ((starts == 2)) || hang ;;
esac
echo "Running on a phone"
echo "Tap on id: continue... COMPLETED"
case "$PLAYS" in
  "never ends") hang ;;
  fails)
    printf '%s' "$STEPS" >"$4/.maestro/tests/$starts/commands-(run).json"
    exit 1 ;;
esac
"""
# The phone that Maestro left busy: it says only at the second question what is installed.
ADB = """#!/usr/bin/env bash
echo "$*" >>"$FOLDER/asked"
(($(grep -c "pm list" "$FOLDER/asked") > 1)) && echo "package:org.example.app"
exit 0
"""
FAILED = {
    "command": {"tapOnElement": {"selector": {"idRegex": "sync-now"}}},
    "metadata": {"status": "FAILED", "error": {"message": "sync-now is not visible"}},
}


class Played:
    def __init__(self, folder: Path) -> None:
        self.folder = folder
        self.program = folder / "played"
        self.program.write_text(PLAYED, "utf-8")
        self.program.chmod(0o755)
        bin_folder = folder / "java" / "bin"
        bin_folder.mkdir(parents=True)
        for name, says in {
            "jstack": "#!/usr/bin/env bash\necho the threads of $1\n",
            "adb": ADB,
        }.items():
            (bin_folder / name).write_text(says, "utf-8")
            (bin_folder / name).chmod(0o755)

    def run(self, plays: str) -> subprocess.CompletedProcess[str]:
        words = ["--env", "APP_ID=org.example.app", "a.yaml", "b.yaml"]
        command: list[str | Path] = [COMMAND, self.folder / "out", *words]
        given = {
            **os.environ,
            "MAESTRO": str(self.program),
            "JAVA_HOME": str(self.folder / "java"),
            "PATH": f"{self.folder / 'java' / 'bin'}:{os.environ['PATH']}",
            "MAESTRO_START_SECONDS": "1",
            "MAESTRO_FLOW_SECONDS": "2",
            "FOLDER": str(self.folder),
            "GITHUB_STEP_SUMMARY": str(self.folder / "summary"),
            "PLAYS": plays,
            "STEPS": json.dumps([FAILED]),
        }
        return subprocess.run(
            command, env=given, capture_output=True, text=True, check=False, timeout=60
        )

    @property
    def starts(self) -> list[str]:
        return (self.folder / "starts").read_text("utf-8").splitlines()

    def has_no_child_left(self) -> bool:
        """One that was ended may stand in the list of processes until somebody looks at it."""
        children = (self.folder / "children").read_text("utf-8").split()
        asked = ["ps", "-o", "stat=", "-p", ",".join(children)]
        for _ in range(20):
            states = subprocess.run(asked, capture_output=True, text=True, check=False).stdout
            if all(state.startswith("Z") for state in states.split()):
                return True
            Event().wait(0.1)
        return False


@pytest.fixture
def maestro(tmp_path: Path) -> Played:
    return Played(tmp_path)


def test_a_flow_that_passes_runs_once(maestro: Played) -> None:
    done = maestro.run("passes")
    assert done.returncode == 0
    assert done.stdout == "Running on a phone\nTap on id: continue... COMPLETED\n"
    out = maestro.folder / "out"
    options = f"--no-reinstall-driver --debug-output {out}"
    assert maestro.starts == [f"test {options} --env APP_ID=org.example.app a.yaml b.yaml"]
    assert not (maestro.folder / "summary").exists()
    # A helper that goes on running keeps everybody else from reading the screen.
    asked = (maestro.folder / "asked").read_text("utf-8").splitlines()
    assert asked == ["shell am force-stop dev.mobile.maestro"]


def test_a_flow_that_fails_is_told_and_not_tried_again(maestro: Played) -> None:
    done = maestro.run("fails")
    assert done.returncode == 1
    assert len(maestro.starts) == 1
    assert "sync-now is not visible" in done.stdout
    assert "HANGS" not in done.stdout


def test_a_start_that_never_speaks_is_ended_and_made_once_more(maestro: Played) -> None:
    done = maestro.run("silent")
    assert done.returncode == 124
    assert len(maestro.starts) == 2
    assert done.stdout.count("MAESTRO HANGS: it reached no phone within 1 seconds") == 2
    assert done.stdout.count("MAESTRO STARTED AGAIN") == 1
    assert done.stdout.count("the threads of ") == 2
    # Its log says what was typed, and a job's log is public.
    assert "typed (six digits) for the 0912345678" in done.stdout
    assert maestro.has_no_child_left()


def test_the_second_start_may_pass(maestro: Played) -> None:
    done = maestro.run("speaks the second time")
    assert done.returncode == 0
    assert len(maestro.starts) == 2
    assert done.stdout.count("MAESTRO STARTED AGAIN") == 1
    # Not before the phone's installer answers again.
    asked = (maestro.folder / "asked").read_text("utf-8").splitlines()
    assert asked == [
        "devices -l",
        *["shell pm list packages org.example.app"] * 2,
        "shell am force-stop dev.mobile.maestro",
    ]
    assert "The phone says what is installed, after 1 seconds" in done.stdout
    assert done.stdout.endswith("Tap on id: continue... COMPLETED\n")


def test_the_summary_counts_the_starts_that_hung(maestro: Played) -> None:
    for _ in range(2):
        maestro.run("speaks the second time")
        (maestro.folder / "starts").unlink()
    assert (maestro.folder / "summary").read_text("utf-8").splitlines() == [
        f"- MAESTRO STARTED AGAIN: start {number} that hung in this step (a.yaml, b.yaml)"
        for number in (1, 2)
    ]


def test_a_flow_that_never_ends_is_a_failure_without_a_second_try(maestro: Played) -> None:
    done = maestro.run("never ends")
    assert done.returncode == 124
    assert len(maestro.starts) == 1
    assert "MAESTRO HANGS: a flow took more than 2 seconds" in done.stdout
    assert "AGAIN" not in done.stdout
    assert maestro.has_no_child_left()
