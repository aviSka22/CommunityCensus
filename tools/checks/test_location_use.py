"""The check on what a built app asks of the phone's location, in the words of aapt2."""

import plistlib
import subprocess
from pathlib import Path

import pytest

from tools.checks.location_use import on_android

SCRIPT = Path(__file__).with_name("location-use")
ANDROID = "http://schemas.android.com/apk/res/android"
COARSE, FINE, BACKGROUND, SERVICE = (
    f"android.permission.{name}"
    for name in (
        "ACCESS_COARSE_LOCATION",
        "ACCESS_FINE_LOCATION",
        "ACCESS_BACKGROUND_LOCATION",
        "FOREGROUND_SERVICE_LOCATION",
    )
)


def manifest(*asked: str, element: str = "uses-permission", types: str = "0x1") -> str:
    """As `aapt2 dump xmltree` prints the manifest of an app with one service."""
    lines = [f"N: android={ANDROID} (line=2)", "  E: manifest (line=2)"]
    for permission in ("android.permission.INTERNET", *asked):
        name = f'"{permission}" (Raw: "{permission}")'
        lines += [
            f"      E: {element} (line=9)",
            f"        A: {ANDROID}:name(0x01010003)={name}",
        ]
    lines += [
        "      E: application (line=20)",
        "          E: service (line=21)",
        f'            A: {ANDROID}:name(0x01010003)="org.example.Work" (Raw: "org.example.Work")',
        f"            A: {ANDROID}:foregroundServiceType(0x01010599)={types}",
    ]
    return "\n".join(lines)


@pytest.mark.parametrize(
    ("printed", "wrong"),
    [
        (manifest(COARSE, FINE), []),
        (manifest(COARSE, FINE, BACKGROUND), [f"asks for {BACKGROUND}"]),
        (
            manifest(COARSE, FINE, BACKGROUND, element="uses-permission-sdk-23"),
            [f"asks for {BACKGROUND}"],
        ),
        (
            manifest(COARSE, FINE, SERVICE, types="0x9"),
            ["the service org.example.Work goes on reading the location", f"asks for {SERVICE}"],
        ),
        (manifest(COARSE), [f"does not ask for {FINE}"]),
    ],
)
def test_an_android_app(printed: str, wrong: list[str]) -> None:
    def dump(*asked: str) -> str:
        assert asked == ("xmltree", "--file", "AndroidManifest.xml")
        return printed

    assert list(on_android(dump)) == wrong


WHY = {"NSLocationWhenInUseUsageDescription": "To check the village."}
ALWAYS = "NSLocationAlwaysAndWhenInUseUsageDescription"


@pytest.mark.parametrize(
    ("info", "wrong"),
    [
        (WHY, []),
        ({**WHY, "UIBackgroundModes": ["processing"]}, []),
        ({**WHY, ALWAYS: "Always."}, [f"asks for more than it needs: {ALWAYS}"]),
        (
            {**WHY, "UIBackgroundModes": ["processing", "location"]},
            ["goes on reading the location in the background"],
        ),
        ({}, ["does not say why it asks for the location"]),
    ],
)
def test_an_iphone_app(info: dict[str, object], wrong: list[str], tmp_path: Path) -> None:
    app = tmp_path / "preview.app"
    app.mkdir()
    (app / "Info.plist").write_bytes(plistlib.dumps(info, fmt=plistlib.FMT_BINARY))
    done = subprocess.run([SCRIPT, app], check=False, capture_output=True, encoding="utf-8")
    assert done.stderr.splitlines() == [f"preview.app: {problem}" for problem in wrong]
    assert done.returncode == (1 if wrong else 0)
