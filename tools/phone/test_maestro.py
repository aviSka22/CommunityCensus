"""The one command that runs flows, with a Maestro that is played: one that never speaks as well."""

import json
import os
import subprocess
import sys
import zipfile
from pathlib import Path
from threading import Event

import pytest

COMMAND = Path(__file__).parent / "maestro"
# The same program where the machine says that it is a Mac.
ON_A_MAC = """
import runpy, sys
sys.platform = "darwin"
sys.argv = sys.argv[1:]
runpy.run_path(sys.argv[0], run_name="__main__")
"""

# Counts its starts in $FOLDER/starts, notes what it was given, and behaves as $PLAYS says.
PLAYED = """#!/usr/bin/env bash
echo "$*" >>"$FOLDER/starts"
starts="$(wc -l <"$FOLDER/starts")"
# As the file is gone after the run.
cp "${@: -1}" "$FOLDER/last.yaml" 2>/dev/null
while [[ "$1" != --debug-output ]]; do shift; done
out="$2"
hang() { sleep 1000 & echo "$!" >>"$FOLDER/children"; wait; }
mkdir -p "$out/.maestro/tests/$starts"
log="$out/.maestro/tests/$starts/maestro.log"
echo "typed 482913 for the 0912345678" >"$log"
case "$PLAYS" in
  silent) hang ;;
  "speaks the second time") ((starts == 2)) || hang ;;
esac
echo "Running on a phone"
echo "Tap on id: continue... COMPLETED"
case "$PLAYS" in
  "taps again")
    for how in "" COMPLETED SKIPPED COMPLETED FAILED; do
      echo "    Run tap-again.yaml when true is true... $how"
    done ;;
  "never ends") hang ;;
  fails)
    printf '%s' "$STEPS" >"$out/.maestro/tests/$starts/commands-(run).json"
    exit 1 ;;
  "fails without a step")
    echo "[ERROR] the phone went away" >>"$log"
    for call in $(seq 100); do printf '\\tat maestro.One.call%s(One.kt:1)\\n' "$call"; done >>"$log"
    echo "Caused by: it was asked for 482913" >>"$log"
    exit 1 ;;
esac
"""
# The phone that somebody left busy says only at the second question whether our app is installed.
# It keeps the names of the helper's parts that it has, and what was in their files.
ADB = """#!/usr/bin/env bash
echo "$*" >>"$FOLDER/asked"
case "$*" in
  "shell pm list packages dev.mobile.maestro") sed 's/^/package:/' "$FOLDER/helper" ;;
  "shell pm list packages org.example.app")
    (($(grep -c "packages org.example.app" "$FOLDER/asked") > 1)) &&
      echo "package:org.example.app" ;;
  "shell pm grant "*)
    case "$PHONE" in
      "gives nothing") echo "Operation not allowed: it is not one of its own" >&2; exit 1 ;;
    esac ;;
  "install -r "*)
    tries="$(grep -c "^install" "$FOLDER/asked")"
    case "$PHONE" in
      refuses) echo "Failure [INSTALL_FAILED_INSUFFICIENT_STORAGE]"; exit 1 ;;
      hangs) exec sleep 1000 ;;
      "hangs once") ((tries > 1)) || exec sleep 1000 ;;
    esac
    cat "$3" >>"$FOLDER/helper"
    [[ "$PHONE" != "has it and hangs" ]] || ((tries > 1)) || exec sleep 1000 ;;
esac
exit 0
"""
HELPER = ("dev.mobile.maestro", "dev.mobile.maestro.test")
HELPER_ASKED = "shell pm list packages dev.mobile.maestro"
OUR_APP_ASKED = "shell pm list packages org.example.app"
HELPER_STOPPED = "shell am force-stop dev.mobile.maestro"
ALLOWED = [
    f"shell pm grant org.example.app android.permission.ACCESS_{how}_LOCATION"
    for how in ("FINE", "COARSE")
]
FAILED = {
    "command": {"tapOnElement": {"selector": {"idRegex": "sync-now"}}},
    "metadata": {"status": "FAILED", "error": {"message": "sync-now is not visible"}},
}


class Played:
    def __init__(self, folder: Path) -> None:
        self.folder = folder
        # As the pinned one lies in its folder, with the two files of the helper in its library.
        # In the place of an app, each holds the name of that app.
        self.program = folder / "maestro/bin/maestro"
        library = folder / "maestro/lib/maestro-client.jar"
        for place in (self.program, library):
            place.parent.mkdir(parents=True)
        with zipfile.ZipFile(library, "w") as files:
            for name, file in zip(HELPER, ("maestro-app.apk", "maestro-server.apk"), strict=True):
                files.writestr(file, f"{name}\n")
        self.has(*HELPER)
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

    def has(self, *names: str) -> None:
        """Which parts of Maestro's helper are on the phone."""
        (self.folder / "helper").write_text("".join(f"{name}\n" for name in names), "utf-8")

    def run(
        self, plays: str, phone: str = "answers", system: tuple[str, ...] = ()
    ) -> subprocess.CompletedProcess[str]:
        words = ["--env", "APP_ID=org.example.app", "a.yaml", "b.yaml"]
        command: list[str | Path] = [*system, COMMAND, self.folder / "out", *words]
        given = {
            **os.environ,
            "MAESTRO": str(self.program),
            "JAVA_HOME": str(self.folder / "java"),
            "PATH": f"{self.folder / 'java' / 'bin'}:{os.environ['PATH']}",
            "MAESTRO_START_SECONDS": "1",
            "MAESTRO_INSTALL_SECONDS": "1",
            "MAESTRO_FLOW_SECONDS": "2",
            "FOLDER": str(self.folder),
            "GITHUB_STEP_SUMMARY": str(self.folder / "summary"),
            "PLAYS": plays,
            "PHONE": phone,
            "STEPS": json.dumps([FAILED]),
        }
        return subprocess.run(
            command, env=given, capture_output=True, text=True, check=False, timeout=60
        )

    @property
    def starts(self) -> list[str]:
        starts = self.folder / "starts"
        return starts.read_text("utf-8").splitlines() if starts.exists() else []

    @property
    def asked(self) -> list[str]:
        """What the phone was told. The folder of a file that was installed is another each time."""
        lines = (self.folder / "asked").read_text("utf-8").splitlines()
        return [f"install {Path(line).name}" if "install" in line else line for line in lines]

    @property
    def summary(self) -> list[str]:
        summary = self.folder / "summary"
        return summary.read_text("utf-8").splitlines() if summary.exists() else []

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
    assert maestro.summary == []
    # The helper is there, so one question is all that it costs. A helper that goes on running
    # keeps everybody else from reading the screen.
    assert maestro.asked == [HELPER_ASKED, *ALLOWED, HELPER_STOPPED]


def test_on_a_mac_every_run_begins_with_a_tap_that_meets_nothing(maestro: Played) -> None:
    done = maestro.run("passes", system=(sys.executable, "-c", ON_A_MAC))
    assert (done.returncode, done.stderr) == (0, "")
    [start] = maestro.starts
    options, run = start.rsplit(" ", 1)
    out = maestro.folder / "out"
    assert options == f"test --debug-output {out} --env APP_ID=org.example.app"
    # The run is named after its flows, and goes through them in their order.
    assert Path(run).name == "a+b.yaml"
    assert (maestro.folder / "last.yaml").read_text("utf-8").splitlines() == [
        *["appId: ${APP_ID}", "---"],
        *["- tapOn:", "    point: '2%,50%'", "    optional: true"],
        *(f'- runFlow: "{Path(name).resolve()}"' for name in ("a.yaml", "b.yaml")),
    ]
    assert not Path(run).exists()
    # No phone is asked for a helper there, nor given a permission.
    assert not (maestro.folder / "asked").exists()


@pytest.mark.parametrize(
    ("there", "installed"),
    [
        ((), ["install maestro-app.apk", "install maestro-server.apk"]),
        (HELPER[:1], ["install maestro-server.apk"]),
        (HELPER[1:], ["install maestro-app.apk"]),
    ],
)
def test_what_the_phone_lacks_of_the_helper_is_there_before_maestro_starts(
    maestro: Played, there: tuple[str, ...], installed: list[str]
) -> None:
    maestro.has(*there)
    for _ in range(2):
        assert maestro.run("passes").returncode == 0
    assert maestro.asked == [
        *[HELPER_ASKED, *installed, *ALLOWED, HELPER_STOPPED],
        *[HELPER_ASKED, *ALLOWED, HELPER_STOPPED],
    ]
    assert maestro.summary == []


def test_an_install_that_hangs_is_ended_and_made_once_more(maestro: Played) -> None:
    maestro.has()
    done = maestro.run("passes", "hangs once")
    assert done.returncode == 0
    assert "THE INSTALL HANGS: the phone gave no answer to maestro-app.apk for 1 s" in done.stdout
    # Not before the phone's installer answers again.
    app, server = "install maestro-app.apk", "install maestro-server.apk"
    waited = [*[OUR_APP_ASKED] * 2, HELPER_ASKED]
    taken = [HELPER_ASKED, app, *waited, app, server]
    assert maestro.asked == [*taken, *ALLOWED, HELPER_STOPPED]
    again = "MAESTRO'S HELPER INSTALLED AGAIN"
    assert f"{again}: no step of a flow had run" in done.stdout
    assert maestro.summary == [
        f"- {again}: install 1 that hung in this step (maestro-app.apk)",
    ]
    assert len(maestro.starts) == 1


def test_an_install_that_the_phone_ended_after_all_is_not_made_again(maestro: Played) -> None:
    maestro.has()
    assert maestro.run("passes", "has it and hangs").returncode == 0
    installs = [line for line in maestro.asked if line.startswith("install")]
    assert installs == ["install maestro-app.apk", "install maestro-server.apk"]
    assert len(maestro.summary) == 1


@pytest.mark.parametrize(
    ("phone", "installs", "says"),
    [
        ("hangs", 2, "THE INSTALL HANGS: the phone gave no answer to maestro-app.apk for 1 s"),
        ("refuses", 1, "maestro-app.apk was not installed: Failure [INSTALL_FAILED_INSUFFICIENT_"),
    ],
)
def test_without_its_helper_maestro_does_not_start(
    maestro: Played, phone: str, installs: int, says: str
) -> None:
    maestro.has()
    done = maestro.run("passes", phone)
    assert done.returncode == 1
    assert done.stdout.count(says) == installs
    assert "MAESTRO'S HELPER IS NOT ON THE PHONE: no flow has run" in done.stdout
    assert maestro.asked.count("install maestro-app.apk") == installs
    assert len(maestro.summary) == installs - 1
    assert maestro.starts == []


def test_the_summary_tells_of_choices_that_took_a_second_tap(maestro: Played) -> None:
    told = "TAPPED AGAIN: 2 choices were not chosen after the first tap (a.yaml, b.yaml)"
    done = maestro.run("taps again")
    assert done.returncode == 0
    assert done.stdout.splitlines()[-1] == told
    assert maestro.summary == [f"- {told}"]


def test_a_phone_that_does_not_give_the_location_is_told_of(maestro: Played) -> None:
    done = maestro.run("passes", "gives nothing")
    # The flows run all the same: most of them open no form, and one that does says what it met.
    assert done.returncode == 0
    assert [line for line in done.stdout.splitlines() if "GIVE" in line] == [
        f"THE PHONE DOES NOT GIVE org.example.app ACCESS_{how}_LOCATION: "
        "Operation not allowed: it is not one of its own"
        for how in ("FINE", "COARSE")
    ]


def test_a_flow_that_fails_is_told_and_not_tried_again(maestro: Played) -> None:
    done = maestro.run("fails")
    assert done.returncode == 1
    assert len(maestro.starts) == 1
    assert "sync-now is not visible" in done.stdout
    assert "HANGS" not in done.stdout
    # The step says enough.
    assert "own log" not in done.stdout


def test_a_failure_without_a_step_that_failed_shows_maestros_own_log(maestro: Played) -> None:
    done = maestro.run("fails without a step")
    assert done.returncode == 1
    assert len(maestro.starts) == 1
    _, log = done.stdout.split("MAESTRO FAILED WITHOUT A STEP THAT FAILED: it ended with 1\n")
    assert log.splitlines() == [
        "== The end of Maestro's own log",
        "typed (six digits) for the 0912345678",
        "[ERROR] the phone went away",
        # Of a hundred calls that led there, the first tell enough.
        *[f"\tat maestro.One.call{number}(One.kt:1)" for number in range(1, 6)],
        "Caused by: it was asked for (six digits)",
    ]


def test_a_start_that_never_speaks_is_ended_and_made_once_more(maestro: Played) -> None:
    done = maestro.run("silent")
    assert done.returncode == 124
    assert len(maestro.starts) == 2
    assert done.stdout.count("MAESTRO HANGS: it reached no phone within 1 seconds") == 2
    assert done.stdout.count("MAESTRO STARTED AGAIN") == 1
    assert done.stdout.count("the threads of ") == 2
    # Its log says what was typed, and a job's log is public.
    assert done.stdout.count("typed (six digits) for the 0912345678") == 2
    assert maestro.has_no_child_left()


def test_the_second_start_may_pass(maestro: Played) -> None:
    done = maestro.run("speaks the second time")
    assert done.returncode == 0
    assert len(maestro.starts) == 2
    assert done.stdout.count("MAESTRO STARTED AGAIN") == 1
    # Not before the phone's installer answers again.
    waited = ["devices -l", *[OUR_APP_ASKED] * 2]
    assert maestro.asked == [HELPER_ASKED, *ALLOWED, *waited, HELPER_STOPPED]
    assert "The phone says what is installed, after 1 seconds" in done.stdout
    assert done.stdout.endswith("Tap on id: continue... COMPLETED\n")


def test_the_summary_counts_the_starts_that_hung(maestro: Played) -> None:
    for _ in range(2):
        maestro.run("speaks the second time")
        (maestro.folder / "starts").unlink()
    assert maestro.summary == [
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
