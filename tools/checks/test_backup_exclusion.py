"""The check on a built Android app, on what aapt2 printed for four small apps."""

import json
from pathlib import Path

import pytest

from tools.checks.backup_exclusion import PLACES, problems

FIXTURES = Path(__file__).with_name("fixtures") / "backup-exclusion"


def look(app: str) -> list[str]:
    printed: dict[str, list[str]] = json.loads((FIXTURES / f"{app}.json").read_text("utf-8"))
    return problems(lambda *asked: "\n".join(printed[" ".join(asked)]))


def everything(attribute: str, part: str, places: set[str] = PLACES) -> str:
    return f"{attribute}, {part}: not excluded: {', '.join(sorted(places))}"


@pytest.mark.parametrize(
    ("app", "wrong"),
    [
        # What with-no-backup writes.
        ("everything-left-out", []),
        # The key store library's own rules: everything but its entries would go.
        (
            "one-entry-left-out",
            [
                line
                for attribute, part in (
                    ("fullBackupContent", "full-backup-content"),
                    ("dataExtractionRules", "cloud-backup"),
                    ("dataExtractionRules", "device-transfer"),
                )
                for line in (
                    everything(attribute, part),
                    f"{attribute}, {part}: something is included",
                )
            ],
        ),
        (
            "nothing-said",
            [
                "allowBackup is not false",
                "fullBackupContent names no file",
                "dataExtractionRules names no file",
            ],
        ),
        # One place leaves out one folder only, and the section for transfers is not there.
        (
            "a-section-missing",
            [
                everything("fullBackupContent", "full-backup-content", {"file"}),
                everything("dataExtractionRules", "device-transfer"),
            ],
        ),
    ],
)
def test_an_app_that_would_hand_something_over_is_refused(app: str, wrong: list[str]) -> None:
    assert look(app) == wrong
