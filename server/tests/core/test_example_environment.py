"""The example files name every setting and hold no value."""

from pathlib import Path

import pytest

from app.core.config import (
    BootstrapSettings,
    CommandSettings,
    MigrationSettings,
    OperatorSettings,
    Settings,
    declared_settings,
)

EXAMPLES = Path(__file__).resolve().parents[3] / "ops" / "env"
PROGRAMS = (Settings, MigrationSettings, BootstrapSettings, OperatorSettings, CommandSettings)
# Read by the scripts of ops/, not by the server.
OF_THE_HOST = {"PUBLIC_NAME", "ACME_DIRECTORY", "ACME_CONTACT"}


def test_there_is_one_example_for_each_environment() -> None:
    assert sorted(path.name for path in EXAMPLES.iterdir()) == [
        "development.env.example",
        "live.env.example",
        "test.env.example",
    ]


@pytest.mark.parametrize("environment", ["development", "test", "live"])
def test_the_example_names_every_setting_and_no_value(environment: str) -> None:
    text = (EXAMPLES / f"{environment}.env.example").read_text("utf-8")
    lines = [line for line in text.splitlines() if line.strip()]
    settings = [line for line in lines if not line.startswith("#")]
    assert all(line.endswith("=") and line.count("=") == 1 for line in settings)
    declared = {flags.name for model in PROGRAMS for flags in declared_settings(model).values()}
    assert sorted(line.rstrip("=") for line in settings) == sorted(declared | OF_THE_HOST)
