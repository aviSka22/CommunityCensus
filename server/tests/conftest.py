"""Fixtures that every test may use. All data here is synthetic."""

import io
import json
import logging
from collections.abc import Callable, Iterator
from typing import Any, NamedTuple

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings, load_settings
from app.core.logging import JsonFormatter
from app.main import create_app

STARTING_ENVIRONMENT = {
    "ENVIRONMENT": "test",
    "DATABASE_URL_APP": "postgresql://database.example/census",
}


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
        assert set(error) <= {"code", "message", "request_id", "retry_after_seconds", "fields"}
        assert set(error["message"]) == {"kn", "en"}
        assert error["message"]["kn"].strip()
        assert error["message"]["en"].strip()
        assert error["request_id"]
        return error

    return check
