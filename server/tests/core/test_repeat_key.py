"""The same write sent twice has one effect and one answer."""

import threading
import uuid
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi import FastAPI, Response
from fastapi.testclient import TestClient
from pydantic import BaseModel
from sqlalchemy import Engine, text

from app.core.config import Settings
from app.core.db import transaction
from app.core.errors import ApiError
from app.core.routes import Caller, Db, declare, gated_router
from app.main import create_app
from tests.conftest import ErrorBodyCheck, LogCapture, MarkedValues

NOTHING = "A fixture of the tests."
router = gated_router("/test", "test")
running = threading.Event()
go_on = threading.Event()


class Sent(BaseModel):
    member_id: uuid.UUID
    wait: bool = False
    fail: bool = False


class Kept(BaseModel):
    member_id: uuid.UUID
    effects: int


def _keep(sent: Sent, db: Db) -> Kept:
    """The effect that a test counts is a row of ``device``."""
    db.execute(
        text("INSERT INTO member (id) VALUES (:id) ON CONFLICT DO NOTHING"), {"id": sent.member_id}
    )
    db.execute(
        text("INSERT INTO device (id, member_id) VALUES (gen_random_uuid(), :id)"),
        {"id": sent.member_id},
    )
    if sent.wait:
        running.set()
        assert go_on.wait(10)
    if sent.fail:
        raise ApiError("try_later", retry_after_seconds=1)
    effects = db.execute(
        text("SELECT count(*) FROM device WHERE member_id = :id"), {"id": sent.member_id}
    ).scalar_one()
    return Kept(member_id=sent.member_id, effects=effects)


@router.post("/keep", status_code=201)
@declare("member", write=True, repeat="key", no_audit_reason=NOTHING)
def keep(sent: Sent, db: Db) -> Kept:
    return _keep(sent, db)


@router.post("/open/{place}")
@declare("public", write=True, repeat="key", no_audit_reason=NOTHING)
def keep_for_anyone(place: int, sent: Sent, db: Db) -> Kept:
    return _keep(sent, db)


@router.post("/silent", status_code=204)
@declare("member", write=True, repeat="key", no_audit_reason=NOTHING)
def keep_silently(sent: Sent, db: Db) -> Response:
    _keep(sent, db)
    return Response(status_code=204)


@pytest.fixture
def caller() -> Caller:
    return Caller(member_id=uuid.uuid4(), device_id=uuid.uuid4())


@pytest.fixture
def client(database_settings: Settings, caller: Caller) -> Iterator[TestClient]:
    app = create_app(database_settings, extra=[router])
    app.state.resolvers["member"] = lambda _request: caller
    running.clear()
    go_on.clear()
    with TestClient(app) as test_client:
        yield test_client


def effects(engine: Engine) -> int:
    with transaction(engine) as db:
        return int(db.execute(text("SELECT count(*) FROM device")).scalar_one())


def headers(key: str = "synthetic-key-1") -> dict[str, str]:
    return {"Idempotency-Key": key}


@pytest.mark.parametrize(
    ("path", "status"), [("/v1/test/keep", 201), ("/v1/test/open/1", 200), ("/v1/test/silent", 204)]
)
def test_a_repeat_gets_the_first_answer(
    client: TestClient, engine: Engine, path: str, status: int
) -> None:
    sent = {"member_id": str(uuid.uuid4())}
    first = client.post(path, json=sent, headers=headers())
    again = client.post(path, json=sent, headers=headers())
    assert (first.status_code, again.status_code) == (status, status)
    assert again.content == first.content
    assert first.headers["X-Request-Id"] != again.headers["X-Request-Id"]
    assert effects(engine) == 1


def test_a_key_used_for_something_else_is_refused(
    client: TestClient, engine: Engine, standard_error: ErrorBodyCheck
) -> None:
    sent = {"member_id": str(uuid.uuid4())}
    client.post("/v1/test/open/1", json=sent, headers=headers())
    other_body = client.post(
        "/v1/test/open/1", json={"member_id": str(uuid.uuid4())}, headers=headers()
    )
    other_place = client.post("/v1/test/open/2", json=sent, headers=headers())
    for answer in (other_body, other_place):
        assert answer.status_code == 409
        assert standard_error(answer.json())["code"] == "repeat_key_reused"
    assert effects(engine) == 1


@pytest.mark.parametrize("key", [None, "", "7-chars", "x" * 65, "with a space in it"])
def test_a_write_without_a_good_key_is_refused(
    client: TestClient, engine: Engine, standard_error: ErrorBodyCheck, key: str | None
) -> None:
    answer = client.post(
        "/v1/test/keep",
        json={"member_id": str(uuid.uuid4())},
        headers={} if key is None else headers(key),
    )
    assert answer.status_code == 400
    assert standard_error(answer.json())["code"] == "repeat_key_required"
    assert effects(engine) == 0


def test_two_at_once_have_one_effect(client: TestClient, engine: Engine) -> None:
    sent = {"member_id": str(uuid.uuid4()), "wait": True}

    def send() -> Response:
        return client.post("/v1/test/keep", json=sent, headers=headers())  # type: ignore[return-value]

    with ThreadPoolExecutor(2) as pool:
        first = pool.submit(send)
        assert running.wait(10)
        second = pool.submit(send)
        # The second one must be seen waiting for the first before the first may finish.
        for _ in range(200):
            with transaction(engine) as db:
                waiting = db.execute(text("""
                    SELECT count(*) FROM pg_stat_activity
                    WHERE datname = current_database() AND wait_event_type = 'Lock'
                      AND query LIKE '%INTO idempotency_key%'
                """)).scalar_one()  # fmt: skip
            if waiting:
                break
            threading.Event().wait(0.05)
        assert waiting == 1
        assert not second.done()
        go_on.set()
        answers = [first.result(), second.result()]
    assert [answer.status_code for answer in answers] == [201, 201]
    assert answers[0].content == answers[1].content  # type: ignore[attr-defined]
    assert effects(engine) == 1


def test_a_write_that_failed_leaves_its_key_free(client: TestClient, engine: Engine) -> None:
    member = str(uuid.uuid4())
    failed = client.post(
        "/v1/test/keep", json={"member_id": member, "fail": True}, headers=headers()
    )
    assert (failed.status_code, failed.headers["Retry-After"]) == (503, "1")
    assert effects(engine) == 0
    again = client.post("/v1/test/keep", json={"member_id": member}, headers=headers())
    assert again.status_code == 201
    assert effects(engine) == 1


def test_keys_belong_to_their_caller(client: TestClient, engine: Engine) -> None:
    sent = {"member_id": str(uuid.uuid4())}
    assert client.post("/v1/test/keep", json=sent, headers=headers()).status_code == 201
    assert isinstance(client.app, FastAPI)
    client.app.state.resolvers["member"] = lambda _request: Caller(member_id=uuid.uuid4())
    assert client.post("/v1/test/keep", json=sent, headers=headers()).json()["effects"] == 2
    client.post("/v1/test/open/1", json=sent, headers=headers())
    with transaction(engine) as db:
        keys = (
            db.execute(text("SELECT caller_key FROM idempotency_key ORDER BY id")).scalars().all()
        )
    assert [key.partition(":")[0] for key in keys] == ["member", "member", "address"]
    assert "testclient" not in "".join(keys)


def test_neither_the_key_nor_the_answer_is_logged(
    client: TestClient, engine: Engine, log_capture: LogCapture, marked_values: MarkedValues
) -> None:
    key = marked_values.session
    sent = {"member_id": str(uuid.uuid4())}
    for body in (sent, sent, {"member_id": str(uuid.uuid4()), "note": marked_values.person}):
        client.post("/v1/test/keep", json=body, headers=headers(key))
    assert [line["status"] for line in log_capture.lines if line["event"] == "request"] == [
        201, 201, 409,
    ]  # fmt: skip
    for value in (*marked_values, sent["member_id"]):
        assert value not in log_capture.text


def test_the_contract_shows_the_header_and_its_answers(client: TestClient) -> None:
    assert isinstance(client.app, FastAPI)
    paths = client.app.openapi()["paths"]
    keyed = paths["/v1/test/keep"]["post"]
    assert "Idempotency-Key" in [parameter["name"] for parameter in keyed["parameters"]]
    assert {"400", "401", "403", "409"} <= set(keyed["responses"])
    read = paths["/v1/health/live"]["get"]
    assert "Idempotency-Key" not in [parameter["name"] for parameter in read["parameters"]]
