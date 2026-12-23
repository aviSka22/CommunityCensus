"""The kept build of a phase, in a small repository with builders that are played."""

import hashlib
import json
import os
import re
import shutil
import subprocess
import zipfile
from collections.abc import Callable
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
TAKEN = [
    "tools/phone/phase-build",
    "data/reference/test-only-keys",
    "apps/mobile/src/services/record-store/serialise.ts",
    "apps/mobile/src/storage/migrations/steps.ts",
    "server/tests/fixtures/requests/phase-1",
]
# Numbers that no build has, in the place of today's: they are read, and rise with the stages.
NUMBERS = {TAKEN[2]: ("BYTE_FORMAT", 71), TAKEN[3]: ("STRUCTURE_VERSION", 72)}
PUBLISHED = json.loads((ROOT / "data/reference/test-only-keys/receipt-public.json").read_text())
AUTHORITY = (ROOT / "data/reference/test-only-keys/authority.pem").read_bytes()

# Makes what the real one makes, out of what it is given: the settings as Expo writes them into an
# app, the authority under a name that the build tools shortened, and a key beside the app.
BUILDER = """#!/usr/bin/env python3
import json, os, sys, zipfile
from pathlib import Path
assert "quick" not in sys.argv, "a kept build takes nothing from an earlier one"
out = Path(sys.argv[-1])
keys = json.loads(os.environ["RECEIPT_PUBLIC_KEYS"])
extra = {"variant": sys.argv[1], "apiBaseUrl": os.environ["API_BASE_URL"], "receiptKeys": keys}
told = {"version": "0.9.0", "android": {"versionCode": 4}, "extra": extra}
(out / "throwaway.keystore").write_text("the key that signs")
if "ios" in sys.argv[0]:
    bundle = out / "preview.app/EXConstants.bundle"
    bundle.mkdir(parents=True)
    (bundle / "app.config").write_text(json.dumps(told))
else:
    with zipfile.ZipFile(out / "preview-emulator.apk", "w") as apk:
        apk.writestr("assets/app.config", json.dumps(told))
        apk.writestr("res/x7.pem", Path(os.environ["TEST_AUTHORITY"]).read_bytes())
"""
# In the place of the Mac's own: ditto -c -k --keepParent <app> <zip>
DITTO = """#!/usr/bin/env python3
import sys
from pathlib import Path
import shutil
app, kept = map(Path, sys.argv[-2:])
shutil.make_archive(str(kept.with_suffix("")), "zip", app.parent, app.name)
"""


class Repository:
    def __init__(self, folder: Path) -> None:
        self.folder = folder / "repository"
        self.kept = folder / "kept"
        for name in TAKEN:
            to = self.folder / name
            to.parent.mkdir(parents=True, exist_ok=True)
            (shutil.copytree if (ROOT / name).is_dir() else shutil.copy)(ROOT / name, to)
        for name, (constant, number) in NUMBERS.items():
            source = self.folder / name
            said, found = re.subn(rf"(?<={constant} = )\d+", str(number), source.read_text())
            assert found == 1
            source.write_text(said)
        for name in ("tools/phone/android-build", "tools/phone/ios-build"):
            self.program(self.folder / name, BUILDER)
        self.program(folder / "bin/ditto", DITTO)
        self.path = f"{folder / 'bin'}:{os.environ['PATH']}"
        self.git("init", "--quiet")
        self.git("add", "--all")
        self.git("commit", "--quiet", "--message", "one")
        self.git("tag", "phase-1")

    @staticmethod
    def program(file: Path, says: str) -> None:
        file.parent.mkdir(exist_ok=True)
        file.write_text(says)
        file.chmod(0o755)

    def git(self, *words: str) -> str:
        who = [
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.org",
            "-c",
            "commit.gpgsign=no",
        ]
        done = subprocess.run(
            ["git", *who, *words], cwd=self.folder, check=True, capture_output=True, text=True
        )
        return done.stdout.strip()

    def run(self, *words: str) -> subprocess.CompletedProcess[str]:
        command: list[str | Path] = [self.folder / "tools/phone/phase-build", *words, self.kept]
        env = os.environ | {"PATH": self.path}
        return subprocess.run(command, env=env, check=False, capture_output=True, text=True)

    def both_apps(self) -> None:
        for system in ("android", "ios"):
            done = self.run(system, "phase-1")
            assert (done.returncode, done.stderr) == (0, "")


@pytest.fixture
def repository(tmp_path: Path) -> Repository:
    return Repository(tmp_path)


def test_what_is_kept_says_what_it_is_and_the_checksums_verify(repository: Repository) -> None:
    repository.both_apps()
    done = repository.run("finish", "phase-1")
    assert (done.returncode, done.stderr) == (0, "")
    # The apps and what belongs to them, and no key that signed one.
    assert sorted(file.name for file in repository.kept.iterdir()) == [
        "SHA256SUMS",
        "build-info.json",
        "phase-1-requests.zip",
        "phase-1-simulator.zip",
        "phase-1.apk",
    ]
    assert json.loads((repository.kept / "build-info.json").read_text()) == {
        "tag": "phase-1",
        "commit": repository.git("rev-parse", "HEAD"),
        "app_version": "0.9.0",
        "app_build": 4,
        "byte_format": 71,
        "phone_schema": 72,
        "receipt_key_ids": [PUBLISHED["key_id"]],
        "authority_sha256": hashlib.sha256(AUTHORITY).hexdigest(),
    }
    with zipfile.ZipFile(repository.kept / "phase-1-requests.zip") as requests:
        first = ROOT / "server/tests/fixtures/requests/phase-1/0001.json"
        assert requests.read("0001.json") == first.read_bytes()
        assert len(requests.namelist()) == len(list(first.parent.glob("*.json")))
    check = ["sha256sum", "--strict", "--check", "SHA256SUMS"]
    verified = subprocess.run(check, cwd=repository.kept, check=True, capture_output=True)
    assert verified.stdout.count(b": OK") == 4
    with (repository.kept / "phase-1.apk").open("ab") as apk:
        apk.write(b"!")
    assert subprocess.run(check, cwd=repository.kept, check=False).returncode == 1


def test_a_build_is_never_made_a_second_time(repository: Repository) -> None:
    repository.both_apps()
    before = (repository.kept / "phase-1.apk").read_bytes()
    done = repository.run("android", "phase-1")
    assert (done.returncode, done.stderr) == (1, "phase-build: phase-1.apk is there already\n")
    assert (repository.kept / "phase-1.apk").read_bytes() == before


@pytest.mark.parametrize("step", ["android", "ios", "finish"])
def test_only_the_commit_of_the_tag_is_built(repository: Repository, step: str) -> None:
    repository.both_apps()
    shutil.move(repository.kept, repository.kept.with_name("before"))
    source = repository.folder / TAKEN[2]
    source.write_text(source.read_text() + "// more\n")
    assert "changes that are in no commit" in repository.run(step, "phase-1").stderr
    repository.git("commit", "--all", "--quiet", "--message", "two")
    assert "phase-1 is another commit" in repository.run(step, "phase-1").stderr
    assert "refs/tags/phase-2" in repository.run(step, "phase-2").stderr
    assert "main is not the tag of a phase" in repository.run(step, "main").stderr
    assert not repository.kept.exists()


def changed(member: str, change: Callable[[bytes], bytes]) -> Callable[[Path], None]:
    """Writes the app again with one file in it changed."""

    def write(app: Path) -> None:
        with zipfile.ZipFile(app) as old:
            files = {name: old.read(name) for name in old.namelist()}
        with zipfile.ZipFile(app, "w") as new:
            for name, text in files.items():
                new.writestr(name, change(text) if name.endswith(member) else text)

    return write


def told(**says: object) -> Callable[[Path], None]:
    def change(text: bytes) -> bytes:
        config = json.loads(text)
        config["extra"] |= says
        return json.dumps(config).encode()

    return changed("app.config", change)


def add_authority(app: Path) -> None:
    with zipfile.ZipFile(app, "a") as files:
        files.writestr("res/y2.pem", AUTHORITY)


OTHER = {"key_id": "0" * 16, "public_key": "A" * 44}


@pytest.mark.parametrize("app", ["phase-1.apk", "phase-1-simulator.zip"])
@pytest.mark.parametrize(
    ("spoil", "says"),
    [
        (told(receiptKeys=[]), "does not trust the published receipt key alone"),
        (told(receiptKeys=[OTHER]), "does not trust the published receipt key alone"),
        (told(receiptKeys=[PUBLISHED, OTHER]), "does not trust the published receipt key alone"),
        (told(variant="production"), "is the production app for https://localhost:8443"),
        (told(apiBaseUrl="https://api.example.org"), "is the preview app for https://api.example"),
        (add_authority, "does not trust the published authority alone"),
    ],
)
def test_an_app_that_trusts_anything_else_is_not_kept(
    repository: Repository, app: str, spoil: Callable[[Path], None], says: str
) -> None:
    repository.both_apps()
    spoil(repository.kept / app)
    done = repository.run("finish", "phase-1")
    assert done.returncode == 1
    assert done.stderr.startswith(f"phase-build: {app} {says}")
    assert not (repository.kept / "SHA256SUMS").exists()


def test_an_android_app_with_another_authority_is_not_kept(repository: Repository) -> None:
    repository.both_apps()
    changed(".pem", lambda text: text + b"\n")(repository.kept / "phase-1.apk")
    assert "published authority alone" in repository.run("finish", "phase-1").stderr


def test_nothing_is_kept_beside_the_apps_and_no_app_is_missing(repository: Repository) -> None:
    repository.both_apps()
    key = repository.kept / "throwaway.keystore"
    key.write_text("a key")
    assert "throwaway.keystore" in repository.run("finish", "phase-1").stderr
    key.unlink()
    (repository.kept / "phase-1.apk").unlink()
    assert "holds ['phase-1-simulator.zip']" in repository.run("finish", "phase-1").stderr


def test_a_phase_without_its_requests_is_not_kept(repository: Repository) -> None:
    shutil.rmtree(repository.folder / TAKEN[-1])
    repository.git("commit", "--all", "--quiet", "--message", "two")
    repository.git("tag", "--force", "phase-1")
    repository.both_apps()
    assert "no requests are kept for phase-1" in repository.run("finish", "phase-1").stderr
