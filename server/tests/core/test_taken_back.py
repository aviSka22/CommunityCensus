"""What stays of a request whose work is taken back (S19), counted in rows of ``job``."""

import uuid
from collections.abc import Iterator

import psycopg
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.orm import Session

from app.core.config import Settings, load_settings
from app.core.db import if_taken_back
from app.core.errors import ApiError
from app.core.routes import Caller, Db, declare, gated_router
from app.main import create_app
from tests.conftest import STARTING_ENVIRONMENT, LogCapture
from tests.databases import CensusDatabase

NOTHING = "A fixture of the tests."
router = gated_router("/test", "test")


def _add(db: Session, kind: str) -> None:
    db.execute(text("INSERT INTO job (kind) VALUES (:kind)"), {"kind": kind})


@router.post("/{how}")
@declare("member", write=True, repeat="key", no_audit_reason=NOTHING)
def work(how: str, db: Db) -> str:
    _add(db, "work")
    if_taken_back(db, lambda own: _add(own, "one that stays"))
    if_taken_back(db, lambda own: _add(own, "another that stays"))
    if how == "refused":
        raise ApiError("not_found")
    if how == "refused-and-kept":
        raise ApiError("not_found", keeps_work=True)
    if how == "broken":
        raise RuntimeError
    if how == "refused-twice":
        if_taken_back(db, lambda own: own.execute(text("SELECT 1 / 0")))
        raise ApiError("not_found")
    return "done"


@pytest.fixture
def database_settings(database: CensusDatabase) -> Settings:
    """One connection for the whole server: a request that wanted a second one would hang."""
    given = {"DATABASE_URL_APP": database.app, "DB_POOL_API": "1"}
    return load_settings({**STARTING_ENVIRONMENT, **given})


@pytest.fixture
def client(database_settings: Settings) -> Iterator[TestClient]:
    app = create_app(database_settings, extra=[router])
    caller = Caller(member_id=uuid.uuid4(), device_id=uuid.uuid4())
    app.state.resolvers["member"] = lambda _request: caller
    with TestClient(app) as test_client:
        yield test_client


def kept(engine: Engine) -> list[str]:
    with engine.connect() as connection:
        return list(connection.execute(text("SELECT kind FROM job ORDER BY id")).scalars())


def ask(client: TestClient, how: str) -> int:
    return client.post(
        f"/v1/test/{how}", headers={"Idempotency-Key": "synthetic-key-1"}
    ).status_code


STAYS = ["one that stays", "another that stays"]


@pytest.mark.parametrize(
    ("how", "status", "rows"),
    [
        ("refused", 404, STAYS),
        ("broken", 500, STAYS),
        ("done", 200, ["work"]),
        ("refused-and-kept", 404, ["work"]),
    ],
)
def test_it_is_written_when_the_work_is_taken_back_and_only_then(
    client: TestClient, engine: Engine, how: str, status: int, rows: list[str]
) -> None:
    assert ask(client, how) == status
    assert kept(engine) == rows
    # The key of a request that was taken back is free, and so the next one is a new one.
    assert ask(client, how) == status
    assert kept(engine) == (rows * 2 if rows == STAYS else rows)


def test_it_is_written_when_the_commit_itself_fails(
    client: TestClient, engine: Engine, database: CensusDatabase
) -> None:
    with psycopg.connect(database.admin, autocommit=True) as admin:
        admin.execute("""
            CREATE FUNCTION refuse_at_commit() RETURNS trigger LANGUAGE plpgsql AS
                $$ BEGIN RAISE EXCEPTION 'synthetic'; END $$;
            CREATE CONSTRAINT TRIGGER work_is_refused AFTER INSERT ON job
                DEFERRABLE INITIALLY DEFERRED
                FOR EACH ROW WHEN (NEW.kind = 'work') EXECUTE FUNCTION refuse_at_commit();
        """)
    assert ask(client, "done") == 500
    assert kept(engine) == STAYS


def test_the_refusal_stands_when_it_cannot_be_written(
    client: TestClient, engine: Engine, log_capture: LogCapture
) -> None:
    assert ask(client, "refused-twice") == 404
    assert kept(engine) == []
    assert "refusal_not_recorded" in [line["event"] for line in log_capture.lines]
