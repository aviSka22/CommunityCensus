"""Every failure is answered in one shape, and says nothing about the inside of the server."""

from typing import Annotated, Any

import pytest
from fastapi import APIRouter, FastAPI, HTTPException, Query
from fastapi.testclient import TestClient
from pydantic import BaseModel, ConfigDict, Field

from app.core.errors import CATALOGUE, ApiError
from tests.conftest import ErrorBodyCheck, LogCapture, MarkedValues


class Sample(BaseModel):
    model_config = ConfigDict(extra="forbid")

    count: int = Field(ge=1)
    kind: str = Field(pattern="^[a-z]+$")


@pytest.fixture
def client(app: FastAPI) -> TestClient:
    """The application with a few routes that exist only here."""
    router = APIRouter(prefix="/v1/sample")

    @router.post("")
    def take(sample: Sample) -> Sample:
        return sample

    @router.get("/page")
    def page(number: Annotated[int, Query(ge=1)]) -> int:
        return number

    @router.get("/fails")
    def fails() -> None:
        raise RuntimeError("synthetic-inner-detail at /srv/app/secret_place.py")

    @router.get("/refused/{status}")
    def refused(status: int) -> None:
        raise HTTPException(status, detail="synthetic-inner-detail")

    @router.get("/wait")
    def wait() -> None:
        raise ApiError("not_ready", retry_after_seconds=30)

    app.include_router(router)
    return TestClient(app)


def assert_says_nothing_inner(text: str) -> None:
    for inner in ("Traceback", ".py", "synthetic-inner-detail", "RuntimeError", "pydantic"):
        assert inner not in text


def test_unknown_route(client: TestClient, standard_error: ErrorBodyCheck) -> None:
    answer = client.get("/v1/nowhere")
    assert answer.status_code == 404
    assert standard_error(answer.json())["code"] == "not_found"


def test_wrong_method(client: TestClient, standard_error: ErrorBodyCheck) -> None:
    answer = client.post("/v1/health/live")
    assert answer.status_code == 405
    assert standard_error(answer.json())["code"] == "method_not_allowed"
    assert answer.headers["Allow"] == "GET"


@pytest.mark.parametrize(
    ("body", "fields"),
    [
        (b'{"count": ', [{"path": "body", "reason": "malformed"}]),
        (b"{}", [{"path": f"body.{f}", "reason": "missing"} for f in ("count", "kind")]),
        (b'{"count": 0, "kind": "a"}', [{"path": "body.count", "reason": "out_of_range"}]),
        (b'{"count": 1, "kind": "A9"}', [{"path": "body.kind", "reason": "malformed"}]),
        (b'{"count": 1, "kind": 5}', [{"path": "body.kind", "reason": "wrong_type"}]),
        (b'{"count": 1, "kind": "a", "x": 1}', [{"path": "body", "reason": "unknown_field"}]),
    ],
)
def test_malformed_body(
    client: TestClient, standard_error: ErrorBodyCheck, body: bytes, fields: list[Any]
) -> None:
    answer = client.post("/v1/sample", content=body, headers={"Content-Type": "application/json"})
    assert answer.status_code == 422
    error = standard_error(answer.json())
    assert error["code"] == "invalid_request"
    assert error["fields"] == fields
    assert_says_nothing_inner(answer.text)


def test_what_was_sent_is_never_repeated(client: TestClient, marked_values: MarkedValues) -> None:
    sent = {"count": marked_values.number, "kind": marked_values.person, marked_values.session: 1}
    answers = [
        client.post("/v1/sample", json=sent),
        client.get("/v1/sample/page", params={"number": marked_values.person}),
        client.get(f"/v1/{marked_values.number}"),
    ]
    assert [answer.status_code for answer in answers] == [422, 422, 404]
    for answer in answers:
        assert not [value for value in marked_values if value in answer.text]


def test_unhandled_exception(
    client: TestClient, standard_error: ErrorBodyCheck, log_capture: LogCapture
) -> None:
    answer = client.get("/v1/sample/fails")
    assert answer.status_code == 500
    error = standard_error(answer.json())
    assert error["code"] == "internal_error"
    assert_says_nothing_inner(answer.text)

    logged = [line for line in log_capture.lines if line["event"] == "unhandled_exception"]
    assert len(logged) == 1
    assert logged[0]["request_id"] == error["request_id"]
    assert logged[0]["exception"] == "builtins.RuntimeError"
    assert any("in fails" in place or place.endswith(" fails") for place in logged[0]["places"])
    assert "synthetic-inner-detail" not in log_capture.text


@pytest.mark.parametrize(
    ("raised", "status", "code"),
    [
        (400, 422, "invalid_request"),
        (404, 404, "not_found"),
        (413, 413, "too_large"),
        (502, 500, "internal_error"),
    ],
)
def test_an_error_of_the_framework_takes_our_shape(
    client: TestClient, standard_error: ErrorBodyCheck, raised: int, status: int, code: str
) -> None:
    answer = client.get(f"/v1/sample/refused/{raised}")
    assert answer.status_code == status
    assert standard_error(answer.json())["code"] == code
    assert_says_nothing_inner(answer.text)


def test_the_wait_is_given_in_the_body_and_the_header(
    client: TestClient, standard_error: ErrorBodyCheck
) -> None:
    answer = client.get("/v1/sample/wait")
    assert standard_error(answer.json())["retry_after_seconds"] == 30
    assert answer.headers["Retry-After"] == "30"


def test_every_code_has_both_sentences() -> None:
    assert {"not_found", "method_not_allowed", "invalid_request", "too_large"} <= set(CATALOGUE)
    assert {"not_ready", "internal_error"} <= set(CATALOGUE)
    for code, entry in CATALOGUE.items():
        assert code == entry.code
        assert entry.en.strip()
        assert entry.en.isascii()
        assert any("\u0c80" <= letter <= "\u0cff" for letter in entry.kn)
        assert not any(letter.isascii() and letter.isalpha() for letter in entry.kn)
        assert 400 <= entry.status <= 599
