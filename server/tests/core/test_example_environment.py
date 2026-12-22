"""The example file names every setting and holds no value."""

from pathlib import Path

from app.core.config import (
    BootstrapSettings,
    MigrationSettings,
    OperatorSettings,
    Settings,
    declared_settings,
)

EXAMPLE = Path(__file__).resolve().parents[3] / "ops" / "env" / "example.env"


def test_the_example_file_names_every_setting_and_no_value() -> None:
    lines = [line for line in EXAMPLE.read_text("utf-8").splitlines() if line.strip()]
    settings = [line for line in lines if not line.startswith("#")]
    assert all(line.endswith("=") and line.count("=") == 1 for line in settings)
    programs = (Settings, MigrationSettings, BootstrapSettings, OperatorSettings)
    declared = {flags.name for model in programs for flags in declared_settings(model).values()}
    assert sorted(line.rstrip("=") for line in settings) == sorted(declared)
