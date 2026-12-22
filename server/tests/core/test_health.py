"""The two health routes."""

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import load_settings
from app.core.health import ReadinessChecks
from app.main import create_app
from tests.conftest import STARTING_ENVIRONMENT, ErrorBodyCheck, LogCapture


def readiness_of(client: TestClient) -> ReadinessChecks:
    assert isinstance(client.app, FastAPI)
    checks: ReadinessChecks = client.app.state.readiness
    return checks


def test_live_answers_while_the_process_runs(client: TestClient) -> None:
    answer = client.get("/v1/health/live")
    assert answer.status_code == 200
    assert answer.json() == {"status": "ok"}


def test_ready_lists_every_check(database_client: TestClient) -> None:
    answer = database_client.get("/v1/health/ready")
    assert answer.status_code == 200
    names = ("database", "schema", "logins", "ledger_head", "config", "file_store")
    checks = [{"name": name, "ok": True} for name in names]
    assert answer.json() == {"status": "ok", "checks": checks}


def test_ready_refuses_when_a_check_fails(
    database_client: TestClient, standard_error: ErrorBodyCheck, log_capture: LogCapture
) -> None:
    client = database_client
    readiness_of(client).add("always_failing", lambda: False)
    answer = client.get("/v1/health/ready")
    assert answer.status_code == 503
    assert standard_error(answer.json())["code"] == "not_ready"
    assert client.get("/v1/health/live").status_code == 200
    failed = [line for line in log_capture.lines if line["event"] == "readiness_check_failed"]
    assert [line["check"] for line in failed] == ["always_failing"]


def test_ready_refuses_when_a_check_raises(
    database_client: TestClient, standard_error: ErrorBodyCheck
) -> None:
    client = database_client

    def raises() -> bool:
        raise OSError("database.example refused synthetic-login")

    readiness_of(client).add("raising", raises)
    answer = client.get("/v1/health/ready")
    assert answer.status_code == 503
    assert standard_error(answer.json())["code"] == "not_ready"
    assert "database.example" not in answer.text


def test_the_documentation_pages_are_off_unless_asked_for(client: TestClient) -> None:
    pages = ("/v1/docs", "/v1/openapi.json", "/docs", "/redoc", "/openapi.json")
    assert [client.get(page).status_code for page in pages] == [404] * 5
    with_docs = create_app(load_settings({**STARTING_ENVIRONMENT, "API_DOCS_ENABLED": "true"}))
    assert TestClient(with_docs).get("/v1/openapi.json").status_code == 200
