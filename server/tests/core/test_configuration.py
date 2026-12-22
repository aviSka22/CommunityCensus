"""The server refuses to start on a bad setting, and says which one without its value."""

import os
import subprocess
import sys
from pathlib import Path
from typing import Annotated

import pytest
from pydantic import BaseModel, SecretStr

from app.core.config import (
    ConfigurationError,
    Declared,
    Settings,
    declared_settings,
    load_settings,
)
from tests.conftest import STARTING_ENVIRONMENT

SERVER_FOLDER = Path(__file__).resolve().parents[2]
REQUIRED = sorted(flags.name for flags in declared_settings().values() if flags.required)
SECRET_VALUE = "postgresql://synthetic-login:synthetic-hidden-part@database.example/census"  # noqa: S105


def start(environ: dict[str, str]) -> subprocess.CompletedProcess[str]:
    """Start the real program with exactly these settings."""
    system = {name: os.environ[name] for name in ("PATH", "HOME") if name in os.environ}
    return subprocess.run(
        [sys.executable, "-m", "app"],
        cwd=SERVER_FOLDER,
        env={**system, **environ},
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )


def assert_refused(result: subprocess.CompletedProcess[str], name: str, *values: str) -> None:
    assert result.returncode != 0
    said = result.stdout + result.stderr
    assert name in said
    assert "Traceback" not in said
    for value in values:
        assert value not in said


def test_there_are_required_settings() -> None:
    assert REQUIRED == ["DATABASE_URL_APP", "ENVIRONMENT", "IDENTIFIER_HASH_KEY"]


@pytest.mark.parametrize("missing", REQUIRED)
def test_refuses_when_a_required_setting_is_missing(missing: str) -> None:
    environ = {**STARTING_ENVIRONMENT, "DATABASE_URL_APP": SECRET_VALUE}
    del environ[missing]
    assert_refused(start(environ), f"{missing} is missing", SECRET_VALUE, "synthetic-hidden-part")


@pytest.mark.parametrize("empty", REQUIRED)
def test_an_empty_setting_counts_as_missing(empty: str) -> None:
    with pytest.raises(ConfigurationError, match=f"{empty} is missing"):
        load_settings({**STARTING_ENVIRONMENT, empty: ""})


@pytest.mark.parametrize(
    ("name", "wrong"),
    [("API_PORT", "eighty-eighty"), ("API_PORT", "70001"), ("ENVIRONMENT", "staging-copy")],
)
def test_refuses_a_value_of_the_wrong_type(name: str, wrong: str) -> None:
    result = start({**STARTING_ENVIRONMENT, "DATABASE_URL_APP": SECRET_VALUE, name: wrong})
    assert_refused(result, name, wrong, SECRET_VALUE)


def test_refuses_a_development_only_setting_on_live() -> None:
    environ = {**STARTING_ENVIRONMENT, "ENVIRONMENT": "live", "API_DOCS_ENABLED": "true"}
    assert_refused(start(environ), "API_DOCS_ENABLED is for development only", "true")


def test_allows_a_development_only_setting_off_live() -> None:
    assert load_settings({**STARTING_ENVIRONMENT, "API_DOCS_ENABLED": "true"}).api_docs_enabled


def test_names_every_problem_at_once() -> None:
    with pytest.raises(ConfigurationError) as refused:
        load_settings({"API_PORT": "eighty"})
    assert len(refused.value.problems) == len(REQUIRED) + 1


def test_a_secret_is_not_shown_by_the_settings_object() -> None:
    settings = load_settings({**STARTING_ENVIRONMENT, "DATABASE_URL_APP": SECRET_VALUE})
    assert SECRET_VALUE not in repr(settings)
    assert SECRET_VALUE not in str(settings.model_dump())


def test_every_setting_is_declared_with_its_flags() -> None:
    assert set(declared_settings()) == set(Settings.model_fields)


def test_a_wrong_declaration_is_refused() -> None:
    class NotDeclared(BaseModel):
        port: int

    class SecretInTheOpen(BaseModel):
        key: Annotated[str, Declared("KEY", required=True, secret=True)]

    class RequiredWithDefault(BaseModel):
        key: Annotated[SecretStr, Declared("KEY", required=True, secret=True)] = SecretStr("x")

    for model in (NotDeclared, SecretInTheOpen, RequiredWithDefault):
        with pytest.raises(TypeError):
            declared_settings(model)
