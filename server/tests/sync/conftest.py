"""A server that receives records, and five members whose phones send them."""

import asyncio
import base64
import json
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field
from typing import Any

import httpx2
import psycopg
import pytest
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from starlette.types import Message, Receive
from tools.synthetic.format1_records import Phone, Record, format1_record

from app.core.actor import Actor, acting_as
from app.core.config import Settings
from app.core.db import transaction
from app.core.files import FileStore
from app.core.receipt_key import key_id_of, public_half, receipt_key
from app.core.settings.change import change
from app.main import create_app
from app.modules.people.add_member import add_member
from app.modules.signin.devices import Findings, Held, bind_device
from app.modules.signin.devices import Phone as PhoneFacts
from app.modules.signin.sessions import start_session
from tests.conftest import LogCapture
from tests.databases import CensusDatabase, load_form

OPERATOR = Actor("technical", label="synthetic.operator")
NAME = "Synthetika Udaharane"
MEMBERS = 5
# Every table that an arrival may write.
STORED_IN = (
    "submission", "ledger_entry", "receipt_log", "household", "household_version", "person",
    "person_version",
)  # fmt: skip
# What the signature stands for, in the order of the signed text.
_SIGNED = (
    "record_id", "rev", "payload_hash", "ledger_no", "ledger_epoch", "server_time", "key_id",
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
        """The upload credential, without a session."""
        return {"X-Upload-Credential": self.credential}

    def record(self, number: int, **changes: Any) -> Record:  # noqa: ANN401
        """Household ``number`` of this phone. No other phone has it."""
        record = format1_record(self.phone.member_id.int, number, self.phone, **changes)
        self.world.sent.append(record)
        return record

    def records(self, count: int) -> list[Record]:
        """New households."""
        first, self.made = self.made, self.made + count
        return [self.record(number) for number in range(first, self.made)]

    def send(
        self, *records: Record | Json, headers: dict[str, str] | None = None
    ) -> httpx2.Response:
        """On the session, unless other headers are given."""
        items = [record.as_item() if isinstance(record, Record) else record for record in records]
        return self.world.client.post(
            "/v1/sync/batch", json={"items": items}, headers=headers or self.session
        )

    def answers(self, *records: Record | Json, headers: dict[str, str] | None = None) -> list[Json]:
        """One for each record and in their order, or the test fails."""
        answer = self.send(*records, headers=headers)
        assert answer.status_code == 200, answer.text
        items: list[Json] = answer.json()["items"]
        sent = [
            str(record.record_id) if isinstance(record, Record) else record["record_id"]
            for record in records
        ]
        assert [item["record_id"] for item in items] == sent
        return items

    def send_in_parts(self, receive: Receive, *, packed: bool = False) -> list[Message]:
        """What the server says when the body comes as ``receive`` gives it."""
        said: list[Message] = []
        encoding = [(b"content-encoding", b"gzip")] if packed else []
        scope = {
            "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "POST",
            "scheme": "https", "path": "/v1/sync/batch", "raw_path": b"/v1/sync/batch",
            "root_path": "", "query_string": b"", "client": ("203.0.113.7", 50000),
            "server": ("test", 443),
            "headers": [(b"authorization", self.session["Authorization"].encode()),
                        (b"content-type", b"application/json"), (b"content-length", b"9000"),
                        *encoding],
        }  # fmt: skip

        async def send(message: Message) -> None:
            said.append(message)

        async def exchange() -> None:
            # A server that waits for ever fails the test, and does not stop all of them.
            async with asyncio.timeout(30):
                await self.world.app(scope, receive, send)

        asyncio.run(exchange())
        return said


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
    sent: list[Record] = field(default_factory=list)

    def rows(self, query: str, **given: object) -> list[tuple[Any, ...]]:
        with transaction(self.engine) as db:
            return [tuple(row) for row in db.execute(text(query), given)]

    def one(self, query: str, **given: object) -> tuple[Any, ...]:
        (row,) = self.rows(query, **given)
        return row

    def counts(self) -> dict[str, int]:
        """How many rows each table holds that an arrival writes."""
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
        """Seen by the server at once: it reads the table again."""
        with acting_as(OPERATOR):
            change(self.engine, key, value)
        self.app.state.config_table._refresh()

    def as_admin(self, statement: str, *given: object) -> int:
        """For what no route does yet: switch a member off, lose a phone, end a session."""
        with psycopg.connect(self.database.admin) as admin:
            return admin.execute(statement.encode(), given).rowcount

    def sender(self, number: int) -> Sender:
        """A new member, signed in on a phone of their own."""
        with acting_as(OPERATOR):
            member_id = add_member(self.engine, f"09{number:08}", NAME, "kn")
        return self.sign_in(member_id)

    def sign_in(self, member_id: uuid.UUID) -> Sender:
        """On a new phone, as the routes do it, but without the code by SMS."""
        install_id = uuid.uuid4()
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

    def signs_for(self, answer: Json, record: Record) -> bool:
        """The check of a phone, from the words of the answer alone."""
        receipt = answer["receipt"]
        signed = "\n".join(["census-receipt-v1", *(str(receipt[name]) for name in _SIGNED)])
        try:
            Ed25519PublicKey.from_public_bytes(self.public_key).verify(
                base64.b64decode(receipt["signature"], validate=True), signed.encode()
            )
        except InvalidSignature:
            return False
        return (receipt["record_id"], receipt["rev"], receipt["payload_hash"]) == (
            str(record.record_id),
            record.rev,
            record.payload_hash,
        ) and receipt["key_id"] == key_id_of(self.public_key)


@pytest.fixture
def sync_world(
    database: CensusDatabase,
    database_settings: Settings,
    engine: Engine,
    file_store: FileStore,
    log_capture: LogCapture,
) -> Iterator[SyncWorld]:
    """Five members, each signed in on a phone. After every test the log and the audit trail are
    searched for what the phones hold and for what the families said.
    """
    load_form(database)
    app = create_app(database_settings, file_store=file_store)
    key = public_half(receipt_key(database_settings.receipt_signing_key))
    with TestClient(app) as client:
        world = SyncWorld(app, client, engine, database, key, log_capture)
        world.senders = [world.sender(number) for number in range(MEMBERS)]
        yield world
        secret = {word for sender in world.senders for word in (sender.token, sender.credential)}
        secret |= {word for record in world.sent[:200] for word in _words_of(record)}
        (audited,) = world.one(
            "SELECT string_agg(concat_ws(' ', subject_type, reason_code, detail::text), ' ')"
            " FROM audit_event"
        )
        assert [word for word in secret if word in world.log.text or word in (audited or "")] == []


def _words_of(record: Record) -> Iterator[str]:
    """What a family said that may stand nowhere but in the register, and the bytes themselves."""
    yield base64.b64encode(record.payload).decode()[:60]
    try:
        content = json.loads(record.payload)
        spoken = [content["answers"], *(person["answers"] for person in content["persons"])]
    except (ValueError, KeyError):
        return
    for answers in spoken:
        for code in ("head_name", "name", "mobile", "own_mobile"):
            if isinstance(answers.get(code), str):
                yield answers[code]
