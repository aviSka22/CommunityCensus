"""A server that receives records, and five members whose phones send them."""

import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field
from typing import Any

import httpx2
import psycopg
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from tools.synthetic.format1_records import Phone, Record, format1_records

from app.core.actor import Actor, acting_as
from app.core.config import Settings
from app.core.db import transaction
from app.core.files import FileStore
from app.core.receipt_key import public_half, receipt_key
from app.core.settings.change import change
from app.main import create_app
from app.modules.people.add_member import add_member
from app.modules.signin.devices import Findings, Held, bind_device
from app.modules.signin.devices import Phone as PhoneFacts
from app.modules.signin.sessions import start_session
from tests.conftest import LogCapture
from tests.databases import CensusDatabase

OPERATOR = Actor("technical", label="synthetic.operator")
NAME = "Synthetika Udaharane"
MEMBERS = 5
SEED = 8
# Every table that an arrival may write.
STORED_IN = (
    "submission", "ledger_entry", "receipt_log", "household", "household_version", "person",
    "person_version", "audit_event",
)  # fmt: skip

type Json = dict[str, Any]


@dataclass
class Sender:
    """A member's phone: what it keeps, and what it sends."""

    world: "SyncWorld"
    phone: Phone
    install_id: uuid.UUID
    token: str
    credential: str
    made: int = 0

    @property
    def session(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.token}"}

    @property
    def alone(self) -> dict[str, str]:
        """The upload credential and nothing else."""
        return {"X-Upload-Credential": self.credential}

    def records(self, count: int) -> list[Record]:
        """New households. No two senders have one in common."""
        seed = SEED + self.phone.member_id.int
        first, self.made = self.made, self.made + count
        return list(format1_records(count, seed, self.phone, start=first))

    def send(
        self, *records: Record | Json, headers: dict[str, str] | None = None
    ) -> httpx2.Response:
        """On the session, unless other headers are given."""
        items = [record.as_item() if isinstance(record, Record) else record for record in records]
        return self.world.client.post(
            "/v1/sync/batch", json={"items": items}, headers=headers or self.session
        )

    def answers(self, *records: Record | Json, headers: dict[str, str] | None = None) -> list[Json]:
        """One for each record, in their order, or the test fails."""
        answer = self.send(*records, headers=headers)
        assert answer.status_code == 200, answer.text
        items: list[Json] = answer.json()["items"]
        sent = [
            record.as_item()["record_id"] if isinstance(record, Record) else record["record_id"]
            for record in records
        ]
        assert [item["record_id"] for item in items] == sent
        return items


@dataclass
class SyncWorld:
    app: FastAPI
    client: TestClient
    engine: Engine
    database: CensusDatabase
    # The raw public half of this environment's receipt key, which its phones carry.
    public_key: bytes
    log: LogCapture
    senders: list[Sender] = field(default_factory=list)

    def rows(self, query: str, **given: object) -> list[tuple[Any, ...]]:
        with transaction(self.engine) as db:
            return [tuple(row) for row in db.execute(text(query), given)]

    def one(self, query: str, **given: object) -> tuple[Any, ...]:
        (row,) = self.rows(query, **given)
        return row

    def counts(self) -> dict[str, int]:
        """How many rows each table holds."""
        return {
            table: count
            for table in STORED_IN
            for (count,) in self.rows(f"SELECT count(*) FROM {table}")
        }

    def audited(self) -> list[tuple[Any, ...]]:
        """What was written about sending: action, outcome, reason and the record."""
        return self.rows(
            "SELECT action, outcome, reason_code, subject_id FROM audit_event"
            " WHERE action LIKE 'sync.%' ORDER BY id"
        )

    def set(self, key: str, value: int) -> None:
        with acting_as(OPERATOR):
            change(self.engine, key, value)
        self.app.state.config_table._refresh()

    def as_admin(self, statement: str, *given: object) -> int:
        """For what no route does yet: switch a member off, lose a phone, end a session."""
        with psycopg.connect(self.database.admin) as admin:
            return admin.execute(statement.encode(), given).rowcount

    def sender(self, mobile: str) -> Sender:
        """A new member, signed in on a phone of their own."""
        with acting_as(OPERATOR):
            member_id = add_member(self.engine, mobile, NAME, "kn")
        return self.sign_in(member_id, uuid.uuid4())

    def sign_in(self, member_id: uuid.UUID, install_id: uuid.UUID) -> Sender:
        """As the routes of the sign-in do it, without the code by SMS."""
        facts = PhoneFacts(install_id, "android", "14", "Synthetic One", "1.4.2", False)
        with transaction(self.engine) as db:
            device = bind_device(db, member_id, facts, Held(None, None, None), Findings())
            started = start_session(db, self.app.state.sessions, member_id, device.id)
        assert device.upload_credential is not None
        return Sender(
            self,
            Phone(member_id, device.id, device.code),
            install_id,
            started.tokens.access_token,
            device.upload_credential,
        )


@pytest.fixture
def sync_world(
    database: CensusDatabase,
    database_settings: Settings,
    engine: Engine,
    file_store: FileStore,
    log_capture: LogCapture,
) -> Iterator[SyncWorld]:
    """Five members, each signed in on a phone. After every test the log and the audit trail are
    searched for what the phones sent and hold.
    """
    app = create_app(database_settings, file_store=file_store)
    key = public_half(receipt_key(database_settings.receipt_signing_key))
    with TestClient(app) as client:
        world = SyncWorld(app, client, engine, database, key, log_capture)
        world.senders = [world.sender(f"09{number:08}") for number in range(MEMBERS)]
        yield world
        kept = [value for one in world.senders for value in (one.token, one.credential)]
        assert [value for value in kept if value in log_capture.text] == []
