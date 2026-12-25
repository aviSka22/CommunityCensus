"""The route registry: closed by default."""

import gzip
import uuid
from collections.abc import Callable, Iterator
from typing import Annotated

import pytest
from fastapi import APIRouter, Depends, FastAPI, Query, Request
from fastapi.testclient import TestClient
from pydantic import BaseModel
from sqlalchemy import Engine, text

from app.core.config import Settings, load_settings
from app.core.db import transaction
from app.core.routes import (
    Caller,
    RouteRefusedError,
    declare,
    gated_router,
    undeclared_routes,
)
from app.core.stepup import StepUp
from app.main import create_app
from tests.conftest import STARTING_ENVIRONMENT, ErrorBodyCheck, LogCapture

NOTHING = "A fixture of the tests."
CALLER = Caller(member_id=uuid.uuid4(), device_id=uuid.uuid4())
router = gated_router("/test", "test")


class Sent(BaseModel):
    count: int


@router.get("/undeclared")
def undeclared() -> str:
    return "never seen"


@router.get("/member/{place}")
@declare("member", write=False, repeat="none", no_audit_reason=NOTHING)
def for_member(place: int, request: Request) -> dict[str, object]:
    return {"place": place, "member": str(request.state.caller.member_id)}


@router.post("/upload")
@declare(
    "device-upload",
    write=True,
    repeat="natural",
    repeat_reason=NOTHING,
    no_audit_reason=NOTHING,
)
def for_upload(sent: Sent) -> int:
    return sent.count


off_live_router = gated_router("/test", "test")


@off_live_router.get("/faults")
@declare("public", write=False, repeat="none", no_audit_reason=NOTHING, test_only=True)
def faults() -> str:
    return "seen"


def refusals(engine: Engine) -> list[tuple[object, ...]]:
    with transaction(engine) as db:
        rows = db.execute(
            text("SELECT actor_type, action, outcome, reason_code, detail FROM audit_event"
                 " ORDER BY id")
        )  # fmt: skip
        return [tuple(row) for row in rows]


@pytest.fixture
def fixture_client(database_settings: Settings) -> Iterator[TestClient]:
    with TestClient(create_app(database_settings, extra=[router, off_live_router])) as client:
        yield client


def test_every_route_is_declared(app: FastAPI) -> None:
    assert undeclared_routes(app) == []


def test_an_undeclared_route_fails_the_build(settings: Settings) -> None:
    served = create_app(settings, extra=[router])
    assert undeclared_routes(served) == ["/v1/test/undeclared"]


def test_the_gate_refuses_before_anything_is_read(
    fixture_client: TestClient, standard_error: ErrorBodyCheck, engine: Engine
) -> None:
    asked = [
        fixture_client.get("/v1/test/undeclared"),
        fixture_client.get("/v1/test/member/not-a-number"),
        fixture_client.post("/v1/test/upload", content=b"{not json"),
    ]
    given = [(answer.status_code, standard_error(answer.json())["code"]) for answer in asked]
    assert given == [
        (403, "not_allowed"),
        (401, "sign_in_required"),
        (401, "sign_in_required"),
    ]
    assert refusals(engine) == [
        ("system", "access.refused", "refused", code, {"route": route, "method": method})
        for code, route, method in (
            ("not_allowed", "/v1/test/undeclared", "get"),
            ("sign_in_required", "/v1/test/member/{place}", "get"),
            ("sign_in_required", "/v1/test/upload", "post"),
        )
    ]


def test_a_known_caller_passes_and_leaves_no_refusal(
    fixture_client: TestClient, engine: Engine
) -> None:
    assert isinstance(fixture_client.app, FastAPI)
    fixture_client.app.state.resolvers["member"] = lambda _request: CALLER
    answer = fixture_client.get("/v1/test/member/4")
    assert answer.json() == {"place": 4, "member": str(CALLER.member_id)}
    assert fixture_client.post("/v1/test/upload", json={"count": 1}).status_code == 401
    assert len(refusals(engine)) == 1


def test_a_route_that_names_no_limit_takes_64_kilobytes(
    fixture_client: TestClient, standard_error: ErrorBodyCheck
) -> None:
    """Any phone can send any number of bytes, and the server would hold them all to read them."""
    assert isinstance(fixture_client.app, FastAPI)
    fixture_client.app.state.resolvers["device-upload"] = lambda _request: CALLER
    answers = []
    fits = b'{"count": 4}'.ljust(64 * 1024)
    for sent, encoding in (
        (fits, "identity"), (gzip.compress(fits), "gzip"),
        (fits + b" ", "identity"), (gzip.compress(fits + b" "), "gzip"),
    ):  # fmt: skip
        headers = {"Content-Type": "application/json", "Content-Encoding": encoding}
        answers.append(fixture_client.post("/v1/test/upload", content=sent, headers=headers))
    assert [answer.status_code for answer in answers] == [200, 200, 413, 413]
    assert [answer.json() for answer in answers[:2]] == [4, 4]
    assert [standard_error(answer.json())["code"] for answer in answers[2:]] == ["too_large"] * 2


def test_a_refusal_stands_without_the_database(
    settings: Settings, standard_error: ErrorBodyCheck, log_capture: LogCapture
) -> None:
    away = load_settings(
        {**STARTING_ENVIRONMENT, "DATABASE_URL_APP": "postgresql://census_app@127.0.0.1:1/none"}
    )
    answer = TestClient(create_app(away, extra=[router])).get("/v1/test/undeclared")
    assert answer.status_code == 403
    assert standard_error(answer.json())["code"] == "not_allowed"
    assert "refusal_not_recorded" in [line["event"] for line in log_capture.lines]


def test_a_test_only_route_exists_off_live_only(
    settings: Settings, fixture_client: TestClient
) -> None:
    assert fixture_client.get("/v1/test/faults").json() == "seen"
    live = load_settings({**STARTING_ENVIRONMENT, "ENVIRONMENT": "live"})
    with pytest.raises(RouteRefusedError, match="/v1/test/faults is for tests only"):
        create_app(live, extra=[off_live_router])
    create_app(live)


def test_a_route_beside_the_gate_stops_the_start(settings: Settings) -> None:
    plain = APIRouter()
    plain.get("/beside")(lambda: "never seen")
    with pytest.raises(RouteRefusedError, match="/v1/beside does not pass the gate"):
        create_app(settings, extra=[plain])


def a_write_without_a_repeat_rule() -> None:
    declare("member", write=True, repeat="none", no_audit_reason=NOTHING)


def a_read_with_a_repeat_rule() -> None:
    declare("member", write=False, repeat="key", no_audit_reason=NOTHING)


def a_natural_repeat_without_its_reason() -> None:
    declare("member", write=True, repeat="natural", no_audit_reason=NOTHING)


def no_audit_without_its_reason() -> None:
    declare("member", write=False, repeat="none")


def an_unknown_audit_action() -> None:
    declare("member", write=False, repeat="none", audit="made.up")


def a_named_record_without_an_audit_entry() -> None:
    declare("member", write=False, repeat="none", no_audit_reason=NOTHING, reads_named_record=True)


def a_post_declared_as_a_read() -> None:
    @declare("member", write=False, repeat="none", no_audit_reason=NOTHING)
    def function() -> None: ...

    gated_router("/x", "x").post("/x")(function)


def a_get_declared_as_a_write() -> None:
    @declare("member", write=True, repeat="key", no_audit_reason=NOTHING)
    def function() -> None: ...

    gated_router("/x", "x").get("/x")(function)


def a_proof_of_nobody() -> None:
    declare("public", write=True, repeat="key", no_audit_reason=NOTHING, step_up=True)


def a_proof_beside_the_upload_credential() -> None:
    declare("device-upload", write=True, repeat="key", no_audit_reason=NOTHING, step_up=True)


def a_proof_for_a_read() -> None:
    declare("member", write=False, repeat="none", no_audit_reason=NOTHING, step_up=True)


def a_proof_without_a_repeat_key() -> None:
    declare(
        "member",
        write=True,
        repeat="natural",
        repeat_reason=NOTHING,
        no_audit_reason=NOTHING,
        step_up=True,
    )


def a_proof_that_nobody_asks_for() -> None:
    @declare("member", write=True, repeat="key", no_audit_reason=NOTHING, step_up=True)
    def function() -> None: ...

    gated_router("/x", "x").post("/x")(function)


def a_proof_that_the_declaration_hides() -> None:
    @declare("member", write=True, repeat="key", no_audit_reason=NOTHING)
    def function(_: StepUp) -> None: ...

    gated_router("/x", "x").post("/x")(function)


def a_proof_with_a_query_beside_it() -> None:
    @declare("member", write=True, repeat="key", no_audit_reason=NOTHING, step_up=True)
    def function(_: StepUp, area_id: uuid.UUID) -> None: ...

    gated_router("/x", "x").post("/x")(function)


def a_proof_with_a_query_in_one_model() -> None:
    @declare("member", write=True, repeat="key", no_audit_reason=NOTHING, step_up=True)
    def function(_: StepUp, asked: Annotated[Sent, Query()]) -> None: ...

    gated_router("/x", "x").post("/x")(function)


def a_proof_with_a_query_further_down() -> None:
    def area(area_id: uuid.UUID) -> uuid.UUID:
        return area_id

    @declare("member", write=True, repeat="key", no_audit_reason=NOTHING, step_up=True)
    def function(_: StepUp, _area: Annotated[uuid.UUID, Depends(area)]) -> None: ...

    gated_router("/x", "x").post("/x")(function)


@pytest.mark.parametrize(
    "wrong",
    [
        a_write_without_a_repeat_rule,
        a_read_with_a_repeat_rule,
        a_natural_repeat_without_its_reason,
        no_audit_without_its_reason,
        an_unknown_audit_action,
        a_named_record_without_an_audit_entry,
        a_post_declared_as_a_read,
        a_get_declared_as_a_write,
        a_proof_of_nobody,
        a_proof_beside_the_upload_credential,
        a_proof_without_a_repeat_key,
        a_proof_for_a_read,
        a_proof_that_nobody_asks_for,
        a_proof_that_the_declaration_hides,
        a_proof_with_a_query_beside_it,
        a_proof_with_a_query_in_one_model,
        a_proof_with_a_query_further_down,
    ],
)
def test_a_wrong_declaration_cannot_be_made(wrong: Callable[[], None]) -> None:
    with pytest.raises(ValueError, match=r"repeat|audit|declared as a read|step.up"):
        wrong()


def test_a_proof_can_be_asked_for_further_down() -> None:
    def confirmed(answered: StepUp) -> uuid.UUID:
        return answered

    @declare("member", write=True, repeat="key", no_audit_reason=NOTHING, step_up=True)
    def function(place: int, _: Annotated[uuid.UUID, Depends(confirmed)]) -> None: ...

    gated_router("/x", "x").post("/x/{place}")(function)
