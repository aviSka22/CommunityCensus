"""What the server refuses to start with, and when it calls itself ready."""

import os
import subprocess
import sys
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg import sql

from app.core.config import Settings, load_settings
from app.core.files import FileStore
from app.main import create_app
from app.start import settings_or_refusal
from migrations.upgrade import known_revisions
from tests.conftest import STARTING_ENVIRONMENT, ErrorBodyCheck, LogCapture
from tests.databases import CensusDatabase, new_database, prepare

SERVER_FOLDER = Path(__file__).resolve().parents[2]


def start_with(
    monkeypatch: pytest.MonkeyPatch, address: str, environment: str = "test"
) -> Settings | None:
    for name in list(os.environ):
        monkeypatch.delenv(name)
    settings = {**STARTING_ENVIRONMENT, "ENVIRONMENT": environment, "DATABASE_URL_APP": address}
    for name, value in settings.items():
        monkeypatch.setenv(name, value)
    return settings_or_refusal()


def as_admin(database: CensusDatabase, statement: str) -> None:
    with psycopg.connect(database.admin, autocommit=True) as admin:
        admin.execute(sql.SQL(statement).format(sql.Identifier(database.name)))


def test_it_starts_with_the_application_login(
    database: CensusDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert start_with(monkeypatch, database.app) is not None


def test_it_refuses_a_superuser(
    database: CensusDatabase, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert start_with(monkeypatch, database.admin) is None
    assert "is a superuser" in capsys.readouterr().err


def test_it_refuses_a_login_that_may_delete_submissions(
    database: CensusDatabase, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert start_with(monkeypatch, database.release) is None
    assert "may delete submissions" in capsys.readouterr().err
    as_admin(database, "GRANT DELETE ON submission TO census_app")
    assert start_with(monkeypatch, database.app) is None
    assert "may delete submissions" in capsys.readouterr().err


def test_live_refuses_a_database_that_answers_before_it_has_stored(
    database: CensusDatabase, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    for value in ("off", "local", "on"):
        as_admin(
            database, f"ALTER ROLE census_app IN DATABASE {{}} SET synchronous_commit = {value}"
        )
        started = start_with(monkeypatch, database.app, "live") is not None
        assert started == (value != "off"), value
        assert ("synchronous_commit is off" in capsys.readouterr().err) == (value == "off")
        assert start_with(monkeypatch, database.app, "test") is not None


def test_both_programs_say_why_and_stop(database: CensusDatabase) -> None:
    hidden = "synthetic-hidden-word"
    unreachable = f"postgresql://census_app:{hidden}@127.0.0.1:1/none"
    for program in ("app", "app.worker"):
        for address, reason in ((database.admin, "superuser"), (unreachable, "does not answer")):
            stopped = subprocess.run(  # noqa: S603  # The words are written in this file.
                [sys.executable, "-m", program],
                cwd=SERVER_FOLDER,
                env={**STARTING_ENVIRONMENT, "DATABASE_URL_APP": address},
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )
            assert stopped.returncode == 2
            assert reason in stopped.stderr
            assert hidden not in stopped.stderr + stopped.stdout


def not_ready(client: TestClient, standard_error: ErrorBodyCheck, log: LogCapture) -> list[object]:
    """The checks that failed. The answer names each once and says no more; so does the log."""
    answer = client.get("/v1/health/ready")
    assert answer.status_code == 503
    error = standard_error(answer.json())
    assert error["code"] == "not_ready"
    assert {field["reason"] for field in error["fields"]} == {"check_failed"}
    named = [line["check"] for line in log.lines if str(line["event"]).startswith("readiness_")]
    assert [field["path"] for field in error["fields"]] == named
    return named


def test_a_database_older_than_the_code_is_not_ready(
    file_store: FileStore, standard_error: ErrorBodyCheck, log_capture: LogCapture
) -> None:
    with new_database() as database:
        prepare(database, known_revisions()[-2])
        settings = load_settings({**STARTING_ENVIRONMENT, "DATABASE_URL_APP": database.app})
        with TestClient(create_app(settings, file_store=file_store)) as client:
            assert not_ready(client, standard_error, log_capture) == ["schema"]


def test_a_newer_database_is_ready(database: CensusDatabase, database_client: TestClient) -> None:
    as_admin(database, "UPDATE alembic_version SET version_num = '9999'")
    as_admin(database, "CREATE TABLE added_by_a_later_release (id integer)")
    assert database_client.get("/v1/health/ready").status_code == 200


@pytest.mark.parametrize(
    ("spoil", "check"),
    [
        ("DELETE FROM config WHERE key = 'worker.poll_seconds'", "config"),
        ("GRANT DELETE ON submission TO census_app", "logins"),
        ("UPDATE ledger_head SET last_no = 1", "ledger_head"),
    ],
)
def test_each_check_is_named_in_the_log(
    database: CensusDatabase,
    database_client: TestClient,
    standard_error: ErrorBodyCheck,
    log_capture: LogCapture,
    spoil: str,
    check: str,
) -> None:
    as_admin(database, spoil)
    assert not_ready(database_client, standard_error, log_capture) == [check]


def test_a_database_that_went_away(
    file_store: FileStore, standard_error: ErrorBodyCheck, log_capture: LogCapture
) -> None:
    hidden = "synthetic-hidden-word"
    address = f"postgresql://census_app:{hidden}@127.0.0.1:1/none"
    away = load_settings({**STARTING_ENVIRONMENT, "DATABASE_URL_APP": address})
    with TestClient(create_app(away, file_store=file_store)) as client:
        assert not_ready(client, standard_error, log_capture) == ["database"]
        assert client.get("/v1/health/live").status_code == 200
    assert hidden not in log_capture.text
    assert "127.0.0.1" not in log_capture.text


def test_a_file_store_that_went_away(
    database: CensusDatabase, standard_error: ErrorBodyCheck, log_capture: LogCapture
) -> None:
    away = load_settings(
        {
            **STARTING_ENVIRONMENT,
            "DATABASE_URL_APP": database.app,
            "FILE_STORE_ENDPOINT": "http://127.0.0.1:1",
        }
    )
    with TestClient(create_app(away)) as client:
        assert not_ready(client, standard_error, log_capture) == ["file_store"]
    assert away.file_store_secret_key.get_secret_value() not in log_capture.text
