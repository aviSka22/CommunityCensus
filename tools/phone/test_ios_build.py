"""How the iPhone app is built, beside programs that are played."""

import json
import os
import platform
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# Writes down what it was called with. The project that Expo writes holds what the app is told, and
# the app is made of the project.
PLAYED = """#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
name, words = Path(sys.argv[0]).name, sys.argv[1:]
with open(os.environ["CALLS"], "a") as calls:
    calls.write(json.dumps([name, words, dict(os.environ)]) + "\\n")
project = Path("ios/App.xcworkspace")
if name == "expo":
    assert not project.exists(), "the project of an earlier build is still there"
    project.mkdir(parents=True)
    (project / "told").write_text(os.environ["API_BASE_URL"])
if name == "xcodebuild":
    made = Path(words[words.index("-derivedDataPath") + 1])
    made /= "Build/Products/Release-iphonesimulator"
    (made / "App.app").mkdir(parents=True, exist_ok=True)
    (made / "App.app/told").write_text((project / "told").read_text())
"""
KEPT = {"CODE_SIGN_IDENTITY=-", "CODE_SIGNING_ALLOWED=YES", "CODE_SIGNING_REQUIRED=NO"}


class Mac:
    """A Mac that has the repository's script, and nothing else of the repository."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder
        for program in (
            "programs/pod",
            "programs/xcodebuild",
            "apps/mobile/node_modules/.bin/expo",
        ):
            file = folder / program
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(PLAYED, "utf-8")
            file.chmod(0o755)
        (folder / "tools/phone").mkdir(parents=True)
        shutil.copy(ROOT / "tools/phone/ios-build", folder / "tools/phone")

    def build(self, *quick: str, server: str = "https://localhost:8443") -> dict[str, set[str]]:
        """What each program was told, by its name: Xcode its settings, the others their words."""
        calls = self.folder / "calls"
        calls.unlink(missing_ok=True)
        script = self.folder / "tools/phone/ios-build"
        subprocess.run(
            [script, "preview", "iPhone 17", self.folder / "out", *quick],
            env=os.environ | {
                "PATH": f"{self.folder / 'programs'}:{os.environ['PATH']}",
                "CALLS": str(calls), "API_BASE_URL": server,
            },
            check=True, capture_output=True,
        )  # fmt: skip
        told = {}
        for name, words, _env in map(json.loads, calls.read_text("utf-8").splitlines()):
            told[name] = {word for word in words if "=" in word and not word.startswith("platform")}
        return told

    def app(self) -> str:
        return (self.folder / "out/preview.app/told").read_text("utf-8")


def test_a_quick_build_is_for_the_processor_of_this_mac_alone(tmp_path: Path) -> None:
    told = Mac(tmp_path).build("quick")
    own = {f"ARCHS={platform.machine()}", "GCC_GENERATE_DEBUGGING_SYMBOLS=NO"}
    assert told["xcodebuild"] == KEPT | own


def test_any_other_build_has_every_processor_and_its_debug_symbols(tmp_path: Path) -> None:
    assert Mac(tmp_path).build()["xcodebuild"] == KEPT


def test_the_app_is_told_what_this_build_was_told_and_not_an_earlier_one(tmp_path: Path) -> None:
    mac = Mac(tmp_path)
    for quick in ((), ("quick",)):
        for server in ("https://one.example.org", "https://two.example.org"):
            mac.build(*quick, server=server)
            assert mac.app() == server
