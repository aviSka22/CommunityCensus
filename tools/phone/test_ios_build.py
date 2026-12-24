"""How the iPhone app is built, beside programs that are played, and what is kept between builds."""

import json
import os
import platform
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any, NamedTuple

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[2]
# Writes down what it was called with. The project that Expo writes holds what the app is told, and
# the app is made of the project.
PLAYED = """#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
name, words = Path(sys.argv[0]).name, sys.argv[1:]
if words == ["-version"]:
    sys.exit(print("Xcode 26.6\\nBuild version 17X1"))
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
FETCH = """#!/bin/sh
echo "$HOME/fetched/$1"
"""
SIGNED = {"CODE_SIGN_IDENTITY=-", "CODE_SIGNING_ALLOWED=YES", "CODE_SIGNING_REQUIRED=NO"}


class Call(NamedTuple):
    settings: set[str]
    environment: dict[str, str]


class Mac:
    """A Mac that has the repository's script, and nothing else of the repository."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder
        for program, does in {
            "programs/pod": PLAYED,
            "programs/xcodebuild": PLAYED,
            "fetched/ccache": PLAYED,
            "apps/mobile/node_modules/.bin/expo": PLAYED,
            "tools/dev/fetch-tool": FETCH,
            "tools/load-places/build-bundle": PLAYED,
        }.items():
            file = folder / program
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(does, "utf-8")
            file.chmod(0o755)
        (folder / "tools/phone").mkdir(parents=True)
        shutil.copy(ROOT / "tools/phone/ios-build", folder / "tools/phone")

    def build(self, *quick: str, server: str = "https://localhost:8443", **more: str) -> list[Call]:
        """What pod and Xcode were told."""
        calls = self.folder / "calls"
        calls.unlink(missing_ok=True)
        script = self.folder / "tools/phone/ios-build"
        subprocess.run(
            [script, "preview", "iPhone 17", self.folder / "out", *quick],
            env=os.environ | {
                "PATH": f"{self.folder / 'programs'}:{os.environ['PATH']}",
                "HOME": str(self.folder), "CALLS": str(calls), "API_BASE_URL": server,
            } | more,
            check=True, capture_output=True,
        )  # fmt: skip
        lines = calls.read_text("utf-8").splitlines()
        ran = {name: (words, env) for name, words, env in map(json.loads, lines)}
        return [
            Call({word for word in words if re.match(r"[A-Z_]+=", word)}, environment)
            for words, environment in (ran["pod"], ran["xcodebuild"])
        ]

    def app(self) -> str:
        return (self.folder / "out/preview.app/told").read_text("utf-8")


def test_the_list_of_places_is_made_before_the_app(tmp_path: Path) -> None:
    Mac(tmp_path).build()
    calls = [json.loads(line)[0] for line in (tmp_path / "calls").read_text("utf-8").splitlines()]
    assert calls == ["build-bundle", "expo", "pod", "xcodebuild"]


def test_a_quick_build_is_for_the_processor_of_this_mac_alone(tmp_path: Path) -> None:
    _, xcode = Mac(tmp_path).build("quick")
    own = {f"ARCHS={platform.machine()}", "GCC_GENERATE_DEBUGGING_SYMBOLS=NO"}
    assert xcode.settings == SIGNED | own


def test_a_quick_build_keeps_what_this_xcode_compiled(tmp_path: Path) -> None:
    pod, xcode = Mac(tmp_path).build("quick")
    assert pod.environment["USE_CCACHE"] == "1"
    assert pod.environment["PATH"].startswith(f"{tmp_path}/fetched:")
    assert xcode.environment["CCACHE_DIR"] == f"{tmp_path}/Library/Caches/ccache"
    named = "string:Xcode 26.6 Build version 17X1 "
    assert xcode.environment["CCACHE_COMPILERCHECK"] == named


def test_any_other_build_is_whole_and_takes_nothing_from_an_earlier_one(tmp_path: Path) -> None:
    mac = Mac(tmp_path)
    mac.build("quick")
    pod, xcode = mac.build(USE_CCACHE="1")
    assert xcode.settings == SIGNED
    assert pod.environment["USE_CCACHE"] == "0"
    assert "fetched" not in pod.environment["PATH"]


def test_the_app_is_told_what_this_build_was_told_and_not_an_earlier_one(tmp_path: Path) -> None:
    mac = Mac(tmp_path)
    for quick in ((), ("quick",)):
        for server in ("https://one.example.org", "https://two.example.org"):
            mac.build(*quick, server=server)
            assert mac.app() == server


def in_ci(workflow: str, job: str) -> dict[str, Any]:
    text = (ROOT / ".github/workflows" / workflow).read_text("utf-8")
    found: dict[str, Any] = yaml.safe_load(text)["jobs"][job]
    return found


def test_the_iphone_job_keeps_compiled_libraries_and_downloads_alone() -> None:
    job = in_ci("phone.yml", "ios-simulator")["steps"]
    caches = [step for step in job if step.get("uses", "").startswith("actions/cache")]
    kept = [set(step["with"]["path"].split()) for step in caches]
    compiled = {
        "~/Library/Caches/ccache",
        "apps/mobile/node_modules/expo-modules-jsi/apple/Products",
    }
    downloads = {"~/.cache/communitycensus-tools", "~/Library/Caches/CocoaPods"}
    assert kept == [downloads, compiled, compiled]

    _, restored, saved = caches
    assert saved["with"]["key"] == "${{ steps.compiled.outputs.cache-primary-key }}"
    assert "restore-keys" not in restored["with"]
    for part in (
        "env.XCODE",
        "tools/dev/tools.lock",
        "tools/phone/ios-build",
        "apps/mobile/package-lock.json",
        "apps/mobile/app.config.ts",
        "apps/mobile/modules/**",
        "apps/mobile/plugins/**",
        "apps/mobile/patches/**",
    ):
        assert part in restored["with"]["key"]
    runs = [step.get("run", "") for step in job]
    assert runs.index("npm ci --no-audit --no-fund") < job.index(restored)


def test_the_second_part_of_the_iphone_job_finds_what_the_first_compiled() -> None:
    job = in_ci("phone.yml", "ios-simulator")
    assert job["strategy"]["max-parallel"] == 1
    saved = next(step for step in job["steps"] if "cache/save" in step.get("uses", ""))
    assert saved["if"].startswith("always()")  # also when a flow of the first part failed
    assert not any("matrix" in str(step) for step in job["steps"] if "cache" in str(step))


@pytest.mark.parametrize("job", ["phase-android", "phase-ios"])
def test_a_kept_build_starts_with_the_downloads_of_npm_alone(job: str) -> None:
    for step in in_ci("ci.yml", job)["steps"]:
        assert not step.get("uses", "").startswith("actions/cache"), step
        assert step.get("with", {}).get("cache") in (None, "npm")
