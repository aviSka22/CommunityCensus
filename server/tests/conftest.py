"""Fixtures that every test may use. All data here is synthetic."""

import base64
import io
import json
import logging
import os
import secrets
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any, NamedTuple

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.core.config import Settings, load_settings
from app.core.db import make_engine
from app.core.files import FileStore, LocalFileStore
from app.core.logging import JsonFormatter
from app.main import create_app
from tests.databases import CensusDatabase, bootstrap_alone, new_database, prepare

STARTING_ENVIRONMENT = {
    "ENVIRONMENT": "test",
    "DATABASE_URL_APP": "postgresql://database.example/census",
    "IDENTIFIER_HASH_KEY": secrets.token_hex(32),
    # Nothing answers there. A test that stores files has a store of its own.
    "FILE_STORE_KIND": "s3",
    "FILE_STORE_BUCKET": "files",
    "FILE_STORE_ENDPOINT": "https://127.0.0.1:1",
    "FILE_STORE_ACCESS_KEY": secrets.token_hex(8),
    "FILE_STORE_SECRET_KEY": secrets.token_hex(16),
    "RECEIPT_SIGNING_KEY": base64.b64encode(secrets.token_bytes(32)).decode(),
    "OTP_HASH_KEY": secrets.token_hex(32),
    # The one that live accepts too. A test that sends a code has a provider of its own.
    "OTP_PROVIDER": "msg91",
    "MSG91_AUTH_KEY": secrets.token_hex(12),
    "MSG91_TEMPLATE_KN": "synthetic-kn",
    "MSG91_TEMPLATE_EN": "synthetic-en",
}


def system_environment() -> dict[str, str]:
    """What a program needs of this machine to start at all, and nothing else."""
    names = ("PATH", "HOME", "UV_SYSTEM_CERTS", "UV_CACHE_DIR")
    return {name: os.environ[name] for name in names if name in os.environ}


class MarkedValues(NamedTuple):
    """Four values of the kinds that may never reach a log. None belongs to anyone."""

    person: str
    number: str
    one_time: str
    session: str


class LogCapture:
    """What the server would have written to its log."""

    def __init__(self, stream: io.StringIO) -> None:
        self._stream = stream

    @property
    def text(self) -> str:
        return self._stream.getvalue()

    @property
    def lines(self) -> list[dict[str, Any]]:
        return [json.loads(line) for line in self.text.splitlines()]


@pytest.fixture
def settings() -> Settings:
    return load_settings(STARTING_ENVIRONMENT)


@pytest.fixture
def app(settings: Settings) -> FastAPI:
    return create_app(settings)


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def migrated_database() -> Iterator[CensusDatabase]:
    """At the newest revision, and never written to. Tests take a copy: ``database``."""
    with new_database() as database:
        prepare(database)
        yield database


@pytest.fixture
def database(migrated_database: CensusDatabase) -> Iterator[CensusDatabase]:
    """A database of the test's own. Rights on a database itself are not copied with it."""
    with new_database(migrated_database) as copy:
        bootstrap_alone(copy)
        yield copy


@pytest.fixture
def engine(database: CensusDatabase) -> Iterator[Engine]:
    """As the application's own login."""
    app_engine = make_engine(database.app, pool_size=12)
    yield app_engine
    app_engine.dispose()


@pytest.fixture
def database_settings(database: CensusDatabase) -> Settings:
    return load_settings({**STARTING_ENVIRONMENT, "DATABASE_URL_APP": database.app})


@pytest.fixture
def file_store(tmp_path: Path) -> FileStore:
    folder = tmp_path / "files"
    folder.mkdir()
    return LocalFileStore(folder)


@pytest.fixture
def database_client(database_settings: Settings, file_store: FileStore) -> Iterator[TestClient]:
    """The application on a real database, with its files in a folder."""
    with TestClient(create_app(database_settings, file_store=file_store)) as test_client:
        yield test_client


@pytest.fixture
def marked_values() -> MarkedValues:
    return MarkedValues(
        person="Synthetika Udaharane",
        number="0912345678",
        one_time="739164",
        session="cca_synthetic-marked-value-0000000000000000",
    )


@pytest.fixture
def log_capture() -> Iterator[LogCapture]:
    """The real formatter on the root logger, at the most talkative level."""
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger()
    level = root.level
    root.addHandler(handler)
    root.setLevel(logging.DEBUG)
    yield LogCapture(stream)
    root.setLevel(level)
    root.removeHandler(handler)


type ErrorBodyCheck = Callable[[dict[str, Any]], dict[str, Any]]


@pytest.fixture
def standard_error() -> ErrorBodyCheck:
    """Check the one error shape and give back its inner part."""

    def check(body: dict[str, Any]) -> dict[str, Any]:
        assert set(body) == {"error"}
        error: dict[str, Any] = body["error"]
        assert {"code", "message", "request_id"} <= set(error)
        assert set(error) <= {
            "code", "message", "request_id", "retry_after_seconds", "fields", "params"
        }  # fmt: skip
        assert set(error["message"]) == {"kn", "en"}
        assert error["message"]["kn"].strip()
        assert error["message"]["en"].strip()
        assert error["request_id"]
        return error

    return check
