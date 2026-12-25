"""The server refuses to start on a bad setting, and says which one without its value."""

import os
import subprocess
import sys
from pathlib import Path
from typing import Annotated

import pytest
from pydantic import BaseModel, SecretStr
from tools.keys.published import PUBLISHED_KEYS, PublishedKey

from app.core.config import (
    ConfigurationError,
    Declared,
    Settings,
    declared_settings,
    load_settings,
)
from app.core.files import LocalFileStore, make_file_store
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
    assert REQUIRED == [
        "DATABASE_URL_APP",
        "ENVIRONMENT",
        "FILE_STORE_BUCKET",
        "FILE_STORE_KIND",
        "IDENTIFIER_HASH_KEY",
        "OTP_HASH_KEY",
        "OTP_PROVIDER",
        "RECEIPT_SIGNING_KEY",
    ]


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


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("API_DOCS_ENABLED", "true"),
        ("FAULT_SWITCHES_ENABLED", "true"),
        ("SECURED_STANDIN_ENABLED", "true"),
        ("REQUEST_RECORDER_DIR", "/synthetic-folder"),
    ],
)
def test_refuses_a_development_only_setting_on_live(name: str, value: str) -> None:
    environ = {**STARTING_ENVIRONMENT, "ENVIRONMENT": "live", name: value}
    assert_refused(start(environ), f"{name} is not for live", value)


def test_allows_a_development_only_setting_off_live() -> None:
    assert load_settings({**STARTING_ENVIRONMENT, "API_DOCS_ENABLED": "true"}).api_docs_enabled


def test_names_every_problem_at_once() -> None:
    with pytest.raises(ConfigurationError) as refused:
        load_settings({"API_PORT": "eighty"})
    assert len(refused.value.problems) == len(REQUIRED) + 1


@pytest.mark.parametrize("name", ["DATABASE_URL_RELEASE", "DATABASE_URL_ADMIN"])
def test_refuses_an_address_that_is_not_the_servers(name: str) -> None:
    assert_refused(
        start({**STARTING_ENVIRONMENT, name: SECRET_VALUE}),
        f"{name} may not be given",
        SECRET_VALUE,
    )


OFFSITE = {
    "OFFSITE_BUCKET": "offsite",
    "OFFSITE_ENDPOINT": "https://second.example",
    "OFFSITE_ACCESS_KEY": "synthetic-access",
    "OFFSITE_SECRET_KEY": "synthetic-hidden-part",
    "BACKUP_PUBLIC_KEY": "age1synthetic",
    "BACKUP_SCRATCH_DIR": "/scratch",
}


def test_the_nightly_copy_needs_all_of_its_settings_or_none() -> None:
    assert load_settings(STARTING_ENVIRONMENT).offsite_bucket is None
    assert load_settings({**STARTING_ENVIRONMENT, **OFFSITE}).offsite_bucket == "offsite"
    for name in OFFSITE.keys() - {"OFFSITE_BUCKET"}:
        with pytest.raises(ConfigurationError, match=f"^[^.]+start. {name} is missing.$"):
            load_settings({**STARTING_ENVIRONMENT, **OFFSITE, name: ""})


def test_the_file_store_needs_its_address_and_keys() -> None:
    for name in ("FILE_STORE_ENDPOINT", "FILE_STORE_ACCESS_KEY", "FILE_STORE_SECRET_KEY"):
        with pytest.raises(ConfigurationError, match=f"{name} is missing"):
            load_settings({**STARTING_ENVIRONMENT, name: ""})


@pytest.mark.parametrize("environment", ["development", "test", "live"])
def test_a_local_file_store_is_for_development_only(environment: str) -> None:
    given = {
        **{
            name: value
            for name, value in STARTING_ENVIRONMENT.items()
            if not name.startswith("FILE_STORE_")
        },
        "ENVIRONMENT": environment,
        "FILE_STORE_KIND": "local",
        "FILE_STORE_BUCKET": "/files",
    }
    if environment == "development":
        assert isinstance(make_file_store(load_settings(given)), LocalFileStore)
    else:
        with pytest.raises(ConfigurationError, match="FILE_STORE_KIND may be local in development"):
            load_settings(given)


def test_live_speaks_to_its_stores_over_tls_only() -> None:
    plain = {
        **STARTING_ENVIRONMENT,
        **OFFSITE,
        "FILE_STORE_ENDPOINT": "http://store.example",
        "OFFSITE_ENDPOINT": "http://second.example",
    }
    load_settings(plain)
    with pytest.raises(ConfigurationError) as refused:
        load_settings({**plain, "ENVIRONMENT": "live"})
    assert refused.value.problems == [
        "FILE_STORE_ENDPOINT must begin with https:// on live.",
        "OFFSITE_ENDPOINT must begin with https:// on live.",
    ]


@pytest.mark.parametrize("key", PUBLISHED_KEYS, ids=lambda key: key.source)
def test_live_refuses_a_receipt_key_that_anyone_can_sign_with(key: PublishedKey) -> None:
    setting = key.setting().get_secret_value()
    given = {**STARTING_ENVIRONMENT, "RECEIPT_SIGNING_KEY": setting}
    assert_refused(
        start({**given, "ENVIRONMENT": "live"}),
        "RECEIPT_SIGNING_KEY may not be a test key on live",
        setting,
    )
    assert load_settings(given).receipt_signing_key.get_secret_value() == setting


def test_live_accepts_a_receipt_key_of_its_own() -> None:
    assert load_settings({**STARTING_ENVIRONMENT, "ENVIRONMENT": "live"}).environment == "live"


@pytest.mark.parametrize("environment", ["test", "live"])
def test_a_receipt_key_of_the_wrong_form_is_refused(environment: str) -> None:
    for wrong in ("c3ludGhldGlj", "synthetic hidden part", SECRET_VALUE):
        with pytest.raises(ConfigurationError) as refused:
            load_settings(
                {**STARTING_ENVIRONMENT, "ENVIRONMENT": environment, "RECEIPT_SIGNING_KEY": wrong}
            )
        assert refused.value.problems == [
            "RECEIPT_SIGNING_KEY has a value of the wrong type or outside its limits."
        ]


def test_a_key_goes_with_its_certificate() -> None:
    with pytest.raises(ConfigurationError, match="TLS_KEY_FILE and TLS_CERT_FILE go together"):
        load_settings({**STARTING_ENVIRONMENT, "TLS_KEY_FILE": "/tls/key.pem"})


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
