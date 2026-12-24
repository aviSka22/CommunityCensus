"""Maestro's helper on an Android phone: two small apps, which must be there before Maestro starts.
And one permission of our own app, which Maestro does not give on every phone.

Maestro would install them itself, without a limit: on Android 7 that hung twice, and nothing said
so. With `--no-reinstall-driver` it leaves out each of them that the phone has. So they are
installed here, out of Maestro's own library, with a limit. Its own install does nothing else: it
puts the file on the phone, and looks whether the phone then has it.
"""

import os
import subprocess
import tempfile
import threading
import time
import zipfile
from pathlib import Path

APP = "dev.mobile.maestro"
FILES = {APP: "maestro-app.apk", f"{APP}.test": "maestro-server.apk"}
# The larger one has 10 MB. Our own app, which has more, took 5 to 22 seconds on the emulators.
INSTALL_SECONDS = float(os.environ.get("MAESTRO_INSTALL_SECONDS", "60"))
# After something that hung, for the phone to answer what is installed on it.
READY_SECONDS = float(os.environ.get("MAESTRO_READY_SECONDS", "60"))
AGAIN = "MAESTRO'S HELPER INSTALLED AGAIN"
LOCATION = ("ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION")


def say(line: str) -> None:
    print(line, flush=True)


def count(title: str, what: str, names: list[str]) -> None:
    """What hung stands in the job's summary, or it would be noticed only by its reader."""
    summary = Path(os.environ.get("GITHUB_STEP_SUMMARY") or os.devnull)
    earlier = summary.read_text("utf-8").count(title) if summary.exists() else 0
    with summary.open("a", encoding="utf-8") as lines:
        words = f"{what} {earlier + 1} that hung in this step ({', '.join(names)})"
        lines.write(f"- {title}: {words}\n")


def on_the_phone(*names: str) -> set[str]:
    """The apps on the phone whose names hold one of these."""
    done = subprocess.run(
        ["adb", "shell", "pm", "list", "packages", *names],
        capture_output=True, text=True, timeout=10, check=False,
    )  # fmt: skip
    return {word.removeprefix("package:") for word in done.stdout.split()}


def wait_for_installer(apps: list[str]) -> None:
    """Waits until the phone's installer, which left somebody without an answer, answers again."""
    began = time.monotonic()
    while time.monotonic() - began < READY_SECONDS:
        try:
            if set(apps) <= on_the_phone(*apps):
                took = time.monotonic() - began
                say(f"The phone says what is installed, after {took:.0f} seconds")
                return
        except (OSError, subprocess.TimeoutExpired) as error:
            say(f"The phone does not say what is installed: {type(error).__name__}")
        threading.Event().wait(1)


def missing() -> list[str]:
    """What the phone lacks of the helper. All of it when it does not say: `-r` does no harm."""
    try:
        there = on_the_phone(APP)
    except (OSError, subprocess.TimeoutExpired):
        there = set()
    return [name for name in FILES if name not in there]


def install(file: Path) -> bool | None:
    """Whether the phone took it, or None when it never answered."""
    try:
        done = subprocess.run(
            ["adb", "install", "-r", str(file)],
            capture_output=True, text=True, timeout=INSTALL_SECONDS, check=False,
        )  # fmt: skip
    except subprocess.TimeoutExpired:
        say(f"THE INSTALL HANGS: the phone gave no answer to {file.name} for {INSTALL_SECONDS:g} s")
        return None
    except OSError as error:
        say(f"{file.name} was not installed: {type(error).__name__}")
        return False
    if done.returncode:
        say(f"{file.name} was not installed: {(done.stdout + done.stderr).strip()}")
    return done.returncode == 0


def put_there(program: Path, apps: list[str]) -> bool:
    """Whether the phone has the helper that belongs to this Maestro. An install that hung is made
    once more: no step of a flow has run by then, so no check is tried twice."""
    names = missing()
    if not names:
        return True
    library = program.resolve().parents[1] / "lib/maestro-client.jar"
    with tempfile.TemporaryDirectory() as folder, zipfile.ZipFile(library) as files:
        for name in names:
            file = Path(files.extract(FILES[name], folder))
            took = install(file)
            if took is None:
                say(f"{AGAIN}: no step of a flow had run")
                count(AGAIN, "install", [file.name])
                wait_for_installer(apps)
                # The phone may have ended the first one after all.
                took = name not in missing() or install(file)
            if not took:
                return False
    return True


def allow_location(apps: list[str]) -> None:
    """Lets the app read the location, as Maestro does at each start of an app, with whatever else
    the app asks for. On Android 7 that fails, Maestro says nothing of it, and the phone's own
    question then stood over every form (S15). A flow that starts the app without its data takes the
    permission away: it is there again for the next run. What a flow says of it itself comes later
    and counts."""
    for app in apps:
        for name in LOCATION:
            command = ["adb", "shell", "pm", "grant", app, f"android.permission.{name}"]
            try:
                done = subprocess.run(
                    command, capture_output=True, text=True, timeout=20, check=False
                )
                refused = (done.stdout + done.stderr).strip()
            except (OSError, subprocess.TimeoutExpired) as error:
                refused = type(error).__name__
            if refused:
                say(f"THE PHONE DOES NOT GIVE {app} {name}: {refused.splitlines()[0]}")


def stop() -> None:
    """Else `uiautomator`, with which the drivers find a button, is told: "already registered"."""
    command = ["adb", "shell", "am", "force-stop", APP]
    try:
        subprocess.run(command, capture_output=True, timeout=20, check=True)
    except (OSError, subprocess.SubprocessError) as error:
        say(f"Maestro's helper may still run: {type(error).__name__}")
