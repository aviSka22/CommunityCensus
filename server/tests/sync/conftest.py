"""A server that receives records, and five members whose phones send them."""

import asyncio
import base64
import json
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import UTC, datetime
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
from app.modules.sync.pause import end_pause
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

# A phone that was just installed, and has heard nothing from the server.
FIRST_MARKERS: Json = {
    "ledger_epoch": 1, "secured_up_to": 0, "status": {"epoch": 1, "ledger_no": 0}, "forms": 0,
    "places_version": None,
}  # fmt: skip
NO_RECORDS = dict.fromkeys(
    ("saved", "received", "held", "secured", "trimmed", "stuck", "change_not_sent"), 0
)


@dataclass
class Sender:
    """A member's phone: what it keeps, and what it sends."""

    world: "SyncWorld"
    phone: Phone
    install_id: uuid.UUID
    token: str
    credential: str
    made: int = 0
    # Of the member's files on this phone, and how many reports they made.
    file_id: uuid.UUID = field(default_factory=uuid.uuid4)
    reported: int = 0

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

    def report(self, **changes: Any) -> Json:  # noqa: ANN401
        """The next report of this phone. ``changes`` replace whole parts of it."""
        self.reported += 1
        return {
            "app_version": "1.4.2", "app_build": 142, "platform": "android", "os_version": "14",
            "model": "Synthetic One", "schema_version": 7, "byte_format": 1,
            "form_version_in_use": 1, "cipher_version": "4.12.0 community", "rooted": False,
            "counts": NO_RECORDS, "highest_receipt": None, "file_id": str(self.file_id),
            "file_no": 1, "report_counter": self.reported, "kept_files": [], "events": [],
            "held_listed": [], "declined": [], "free_space_mb": 5120, "trim_due": [],
            "phone_time": "2027-03-08T11:30:00.000Z", "markers": FIRST_MARKERS,
        } | changes  # fmt: skip

    def check_in(
        self,
        headers: dict[str, str] | None = None,
        /,
        **changes: Any,  # noqa: ANN401
    ) -> Json:
        """The answer to the next report, or the test fails."""
        answer = self.world.check_in(self.report(**changes), headers or self.session)
        assert answer.status_code == 200, answer.text
        return dict(answer.json())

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

    def check_in(self, report: Json, headers: dict[str, str]) -> httpx2.Response:
        """What the server says to a report, whatever it is."""
        return self.client.post("/v1/sync/checkin", json=report, headers=headers)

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
        return (receipt["record_id"], receipt["rev"], receipt["payload_hash"]) == (
            str(record.record_id),
            record.rev,
            record.payload_hash,
        ) and self.signed(receipt, "census-receipt-v1", *(receipt[name] for name in _SIGNED))

    def signed(self, answer: Json, *lines: object) -> bool:
        """Whether the signature in this answer is this server's, over exactly these lines."""
        try:
            Ed25519PublicKey.from_public_bytes(self.public_key).verify(
                base64.b64decode(answer["signature"], validate=True),
                "\n".join(map(str, lines)).encode(),
            )
        except InvalidSignature:
            return False
        return bool(answer["key_id"] == key_id_of(self.public_key))

    def lose_after(self, floor: int) -> None:
        lose_after(self.database, floor)

    def raise_epoch(self, floor: int) -> int:
        """What phones see of a restore whose head was ``floor``, without a restore.

        ``test_raise_epoch.py`` has the real one. This adds no entry to the ledger, so a test can
        go on counting.
        """
        (epoch,) = self.one("SELECT epoch + 1 FROM ledger_head")
        issued_at = datetime.now(UTC)
        signed = self.app.state.receipt_signer.resend(
            ledger_epoch=epoch, floor=floor, issued_at=issued_at
        )
        self.as_admin(
            "INSERT INTO resend_instruction"
            " (ledger_epoch, floor, issued_at, reason_code, key_id, signature)"
            " VALUES (%s, %s, %s, 'restored_from_copy', %s, %s)",
            epoch, floor, issued_at, signed.key_id, signed.signature,
        )  # fmt: skip
        self.without_guards("UPDATE ledger_head SET epoch = %(epoch)s", epoch=epoch)
        self.end_pause()
        return int(epoch)

    def end_pause(self) -> None:
        """Only the raise of the epoch does it."""
        with transaction(self.engine) as db:
            end_pause(db, by="synthetic")

    def without_guards(self, *statements: str, **given: object) -> None:
        without_guards(self.database, *statements, **given)


def believes(told: list[Json], receipt: Json) -> bool:
    """The rule of a phone that has heard these instructions (sync-protocol.md, section 5)."""
    epoch = max([1, *(one["ledger_epoch"] for one in told)])
    later = [one for one in told if one["ledger_epoch"] > receipt["ledger_epoch"]]
    return receipt["ledger_epoch"] <= epoch and all(
        receipt["ledger_no"] <= one["floor"] for one in later
    )


def without_guards(database: CensusDatabase, *statements: str, **given: object) -> None:
    """What no login of the server may do."""
    with psycopg.connect(database.admin) as admin:
        admin.execute("SET session_replication_role = replica")
        for statement in statements:
            admin.execute(statement.encode(), given)


def lose_after(database: CensusDatabase, floor: int) -> None:
    """What the server took in after this entry is gone, and nobody tells it (a failover)."""
    without_guards(
        database,
        *(
            f"DELETE FROM {table} WHERE ledger_no > %(floor)s"
            for table in (
                "submission", "receipt_log", "person_version", "household_version",
                "household_release", "ledger_entry",
            )
        ),
        "DELETE FROM person WHERE id NOT IN (SELECT person_id FROM person_version)",
        "DELETE FROM household WHERE id NOT IN (SELECT household_id FROM household_version)",
        "UPDATE household SET (status, hold_reason, version, ledger_no) = ("
        " SELECT data ->> 'status', data ->> 'hold_reason', version, ledger_no"
        " FROM household_version WHERE household_id = household.id"
        " ORDER BY version DESC LIMIT 1)",
        "UPDATE ledger_head SET (last_no, last_entry_hash) = ("
        " SELECT ledger_no, entry_hash FROM ledger_entry WHERE ledger_no = %(floor)s)",
        floor=floor,
    )  # fmt: skip


@contextmanager
def world_on(
    database: CensusDatabase,
    settings: Settings,
    engine: Engine,
    file_store: FileStore,
    log: LogCapture,
) -> Iterator[SyncWorld]:
    """A server that runs on this database, and nobody signed in yet."""
    app = create_app(settings, file_store=file_store)
    key = public_half(receipt_key(settings.receipt_signing_key))
    with TestClient(app) as client:
        yield SyncWorld(app, client, engine, database, key, log)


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
    with world_on(database, database_settings, engine, file_store, log_capture) as world:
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
