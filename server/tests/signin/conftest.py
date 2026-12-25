"""A server that signs people in, and phones that talk to it."""

import re
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field, replace
from typing import Any

import httpx2
import psycopg
import pytest
from fastapi import APIRouter, FastAPI, Request
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from app.core.actor import Actor, acting_as
from app.core.config import Settings
from app.core.db import transaction
from app.core.files import FileStore
from app.core.routes import declare, gated_router
from app.core.settings.change import change
from app.main import create_app
from app.modules.people.add_member import add_member
from app.modules.signin.sms import OtpMessage, SmsNotSentError
from tests.conftest import LogCapture
from tests.databases import CensusDatabase

OPERATOR = Actor("technical", label="synthetic.operator")
NAME = "Synthetika Udaharane"
ADDRESS = "203.0.113.7"
_CODE = re.compile(r"\b[0-9]{6}\b")
_SECRET_FIELDS = ("access_token", "refresh_token", "upload_credential", "nonce")

router = gated_router("/test", "test")


@router.get("/me")
@declare("member", write=False, repeat="none", no_audit_reason="A fixture of the tests.")
def who_am_i(request: Request) -> dict[str, str]:
    caller = request.state.caller
    return {
        "member_id": str(caller.member_id),
        "device_id": str(caller.device_id),
        "session_id": str(caller.session_id),
    }


class FakeSms:
    """Keeps every message instead of sending it."""

    name = "fake"

    def __init__(self) -> None:
        self.sent: list[tuple[str, OtpMessage]] = []
        self.fails: str | None = None

    def send(self, mobile: str, message: OtpMessage) -> str:
        if self.fails is not None:
            raise SmsNotSentError(self.fails)
        self.sent.append((mobile, message))
        return str(len(self.sent))

    def code(self, mobile: str) -> str:
        """The newest one sent to this number."""
        return next(message.code for number, message in reversed(self.sent) if number == mobile)


@dataclass
class Phone:
    """One installation of the app, and what it keeps."""

    server: "Server"
    install_id: str
    address: str
    headers: dict[str, str]
    kept: dict[str, Any] = field(default_factory=dict)

    def post(
        self, path: str, body: dict[str, Any] | None, key: str | None = None, **headers: str
    ) -> httpx2.Response:
        client = self.server.from_address(self.address)
        sent = {
            "X-Install-Id": self.install_id,
            "X-App-Version": "1.4.2",
            "Idempotency-Key": key or str(uuid.uuid4()),
            **self.headers,
            **headers,
        }
        answer = client.post(f"/v1/signin/{path}", json=body, headers=sent)
        self.server.remember(answer)
        return answer

    def ask(self, mobile: str, key: str | None = None) -> httpx2.Response:
        self.server.seen.add(mobile)
        return self.post("otp/request", {"mobile": mobile}, key)

    def verify(
        self,
        mobile: str,
        code: str | None = None,
        key: str | None = None,
        **given: Any,  # noqa: ANN401
    ) -> httpx2.Response:
        """With the newest code that was sent, unless another is given."""
        body = {
            "mobile": mobile,
            "code": code or self.server.sms.code(mobile),
            "language": "kn",
            "has_upload_credential": False,
            "platform": "android",
            "os_version": "14",
            "model": "Synthetic One",
            **given,
        }
        return self.post("otp/verify", body, key)

    def sign_in(self, mobile: str, **given: Any) -> dict[str, Any]:  # noqa: ANN401
        """Ask for a code, use it, and keep what comes back."""
        asked = self.ask(mobile)
        assert asked.status_code == 202, asked.text
        answer = self.verify(mobile, **given)
        assert answer.status_code == 200, answer.text
        self.kept |= answer.json()
        return self.kept

    def refresh(self, token: str) -> httpx2.Response:
        return self.post("refresh", {"refresh_token": token})

    def me(self, token: str) -> httpx2.Response:
        client = self.server.from_address(self.address)
        return client.get("/v1/test/me", headers={"Authorization": f"Bearer {token}"})

    @property
    def held(self) -> dict[str, str]:
        """What it sends of itself when it signs in again."""
        return {name: self.kept[name] for name in ("member_id", "device_id", "device_code")}


@dataclass
class Server:
    app: FastAPI
    client: TestClient
    engine: Engine
    sms: FakeSms
    database: CensusDatabase
    # Everything that may stand in no log line and in no audit row.
    seen: set[str] = field(default_factory=set)

    def from_address(self, address: str) -> TestClient:
        """The same running server, called from this address."""
        if address == ADDRESS:
            return self.client
        other = TestClient(self.app, client=(address, 50000))
        other.portal = self.client.portal
        return other

    def remember(self, answer: httpx2.Response) -> None:
        body = answer.json() if answer.content else {}
        self.seen |= {body[name] for name in _SECRET_FIELDS if body.get(name)}

    def phone(
        self,
        install_id: str | None = None,
        address: str = ADDRESS,
        headers: dict[str, str] | None = None,
    ) -> Phone:
        return Phone(self, install_id or str(uuid.uuid4()), address, headers or {})

    def member(self, mobile: str, language: str = "kn") -> uuid.UUID:
        self.seen.add(mobile)
        with acting_as(OPERATOR):
            return add_member(self.engine, mobile, NAME, language)

    def set(self, key: str, value: int) -> None:
        """Seen by the server at once: it reads the table again."""
        with acting_as(OPERATOR):
            change(self.engine, key, value)
        self.app.state.config_table._refresh()

    def rows(self, query: str, **given: object) -> list[tuple[Any, ...]]:
        with transaction(self.engine) as db:
            return [tuple(row) for row in db.execute(text(query), given)]

    def as_admin(self, statement: str, *given: object) -> int:
        """For what no program may do: turn the clock back, or lose a row as a restore does."""
        with psycopg.connect(self.database.admin) as admin:
            return admin.execute(statement.encode(), given).rowcount

    def later(self, seconds: float) -> None:
        """As if this much time had gone by since everything that happened so far."""
        for table, columns in (
            ("otp_code", ("created_at", "expires_at")),
            ("device", ("created_at", "step_up_registered_at")),
            ("step_up_challenge", ("created_at", "expires_at", "used_at")),
            (
                "session",
                (
                    "created_at",
                    "access_expires_at",
                    "refresh_last_used_at",
                    "absolute_expires_at",
                    "ended_at",
                ),
            ),
        ):
            moved = ", ".join(
                f"{name} = {name} - make_interval(secs => {seconds})" for name in columns
            )
            # The triggers, which let nobody change a time, are off on this one connection.
            self.as_admin(f"SET session_replication_role = replica; UPDATE {table} SET {moved}")

    def with_roles(self, *roles: str) -> None:
        self.app.state.sessions = replace(
            self.app.state.sessions, roles_of=lambda _db, _member: frozenset(roles)
        )

    def audited(self, *actions: str) -> list[tuple[Any, ...]]:
        """Action, outcome and reason of every entry but those of the technical team."""
        found = self.rows(
            "SELECT action, outcome, reason_code FROM audit_event"
            " WHERE actor_type <> 'technical' ORDER BY id"
        )
        return [row for row in found if not actions or row[0] in actions]


@pytest.fixture
def routers() -> list[APIRouter]:
    """What the server serves beside its own routes. A module may give it others."""
    return [router]


@pytest.fixture
def server(
    database: CensusDatabase,
    database_settings: Settings,
    engine: Engine,
    file_store: FileStore,
    log_capture: LogCapture,
    routers: list[APIRouter],
) -> Iterator[Server]:
    """Without the floor, which has its own test. After every test its log and its audit trail are
    searched for each number, code, token and credential that it saw.
    """
    with acting_as(OPERATOR):
        change(engine, "otp_answer_floor_ms", 0)
    sms = FakeSms()
    app = create_app(database_settings, extra=routers, file_store=file_store, sms_provider=sms)
    with TestClient(app, client=(ADDRESS, 50000)) as client:
        server = Server(app, client, engine, sms, database)
        yield server
        seen = server.seen | {message.code for _number, message in sms.sent}
        assert [value for value in seen if _is_in(value, log_capture)] == []
        # Among the 64 digits of a hash those of a code stand now and then, and mean nothing.
        entries = server.rows(
            "SELECT concat_ws(' ', actor_label, action, subject_type, reason_code,"
            " regexp_replace(detail::text, '[0-9a-f]{64}', '', 'g')) FROM audit_event"
        )
        assert [value for value in seen for (entry,) in entries if value in entry] == []


def _is_in(value: str, log: LogCapture) -> bool:
    """The time, the milliseconds and the ID of a request hold digits that mean nothing."""
    kept = [
        {name: said for name, said in line.items() if name not in {"at", "ms", "request_id"}}
        for line in log.lines
    ]
    return value in str(kept)
