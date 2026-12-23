"""The log line of a request, and what may never be in it."""

import logging

import pytest
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient

from app.core.logging.redaction import is_denied
from tests.conftest import LogCapture, MarkedValues

CLIENT_HEADERS = {
    "X-App-Version": "1.4.2",
    "X-App-Build": "118",
    "X-Platform": "android",
    "X-OS-Version": "7.1.1",
}


def request_lines(log_capture: LogCapture) -> list[dict[str, object]]:
    return [line for line in log_capture.lines if line["event"] == "request"]


def test_a_request_writes_one_line(client: TestClient, log_capture: LogCapture) -> None:
    answer = client.get("/v1/health/live", headers=CLIENT_HEADERS)
    (line,) = request_lines(log_capture)
    assert line.pop("at")
    milliseconds = line.pop("ms")
    assert isinstance(milliseconds, float)
    assert line == {
        "level": "INFO",
        "logger": "app.request",
        "event": "request",
        "request_id": answer.headers["X-Request-Id"],
        "route": "/v1/health/live",
        "method": "GET",
        "status": 200,
        "app_version": "1.4.2",
        "app_build": "118",
        "platform": "android",
        "os_version": "7.1.1",
    }


def test_every_answer_has_its_own_request_id(client: TestClient) -> None:
    sent = {"X-Request-Id": "chosen-by-the-client"}
    paths = ("/v1/health/live", "/v1/health/ready", "/v1/nowhere", "/v1/health/live")
    given = [client.get(path, headers=sent).headers["X-Request-Id"] for path in paths]
    assert len(set(given)) == len(paths)
    assert "chosen-by-the-client" not in given


def test_a_path_that_is_not_a_route_is_not_logged(
    client: TestClient, log_capture: LogCapture, marked_values: MarkedValues
) -> None:
    client.get(f"/v1/{marked_values.number}")
    (line,) = request_lines(log_capture)
    assert line["route"] is None
    assert marked_values.number not in log_capture.text


def test_no_marked_value_reaches_the_log(
    app: FastAPI, log_capture: LogCapture, marked_values: MarkedValues
) -> None:
    """Every way in: path, query, headers, body, a careless log call, an exception, a library."""
    router = APIRouter(prefix="/v1/sample")
    person, number, one_time, session = marked_values
    log = logging.getLogger("app.sample")
    library = logging.getLogger("some.library")

    @router.post("/{subject}")
    def careless(subject: str, body: dict[str, str]) -> None:
        log.warning("saw %s", body)
        log.warning(
            "careless",
            extra={
                "fields": {
                    "head_name": person,
                    "mobileNumber": number,
                    "otp": one_time,
                    "access-token": session,
                    "answers": body,
                    "kept": {"rows": [{"name": person, "position": 3}]},
                }
            },
        )
        library.error(ValueError(f"row holds {person}, {number}"))
        library.error("failed for %s", number)
        library.error(f"first line\n{person} {session}")
        raise RuntimeError(f"{person} {number} {one_time} {session} {subject}")

    app.include_router(router)
    answer = TestClient(app).post(
        f"/v1/sample/{number}",
        params={"q": person, "code": one_time},
        json={"name": person, "mobile": number, "code": one_time, "token": session},
        headers={
            "Authorization": f"Bearer {session}",
            "X-App-Version": number,
            "X-App-Build": number,
            "X-Platform": person,
            "X-OS-Version": one_time,
            "X-Request-Id": session,
            "User-Agent": person,
        },
    )
    assert answer.status_code == 500
    assert [value for value in marked_values if value in log_capture.text] == []
    # The useful half of each line is still there.
    careless_line = next(line for line in log_capture.lines if line["event"] == "careless")
    assert careless_line["kept"] == {"rows": [{"position": 3}]}


@pytest.mark.parametrize(
    "key",
    ["name", "head_name", "nameKn", "mobile", "mobileNumber", "code", "otp_code", "token",
     "access-token", "payload", "answers", "Authorization", "PASSWORD", "answers.q3",
     "nonce", "X-Step-Up-Proof", "step_up_secret"],
)  # fmt: skip
def test_denied_keys(key: str) -> None:
    assert is_denied(key)


@pytest.mark.parametrize(
    "key", ["route", "status", "ms", "record_id", "reason", "job_kind", "app_version", "check"]
)
def test_allowed_keys(key: str) -> None:
    assert not is_denied(key)
