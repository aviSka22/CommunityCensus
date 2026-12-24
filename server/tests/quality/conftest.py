"""Members who ask about numbers, on a server that has places and households."""

import json
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

import httpx2
import pytest
from pydantic import SecretStr
from sqlalchemy import text
from tools.synthetic.format1_records import Record

from app.core.db import transaction
from app.core.instants import INDIAN_TIME
from app.core.keyed_hash import keyed_hash
from app.core.place_files import Area
from tests.areas.conftest import Places
from tests.areas.samples import DISTRICT, HOBLI, PLACES, TALUK, VILLAGE
from tests.sync.conftest import Sender, SyncWorld, sync_world

__all__ = ["sync_world"]

PATH = "/v1/households/already-counted"
IN_THE_VILLAGE = (DISTRICT, TALUK, HOBLI, VILLAGE)

type Json = dict[str, Any]


@dataclass
class Desk:
    """The question as the phones ask it, and what is left of it on the server."""

    world: SyncWorld
    numbers: set[str] = field(default_factory=set)
    answers: list[str] = field(default_factory=list)

    @property
    def member(self) -> Sender:
        return self.world.senders[0]

    @property
    def other_member(self) -> Sender:
        return self.world.senders[1]

    def ask(
        self, mobile: str, check_id: uuid.UUID | None = None, by: Sender | None = None
    ) -> httpx2.Response:
        self.numbers.add(mobile)
        answer = self.world.client.post(
            PATH,
            json={"check_id": str(check_id or uuid.uuid4()), "mobile": mobile},
            headers=(by or self.member).session,
        )
        self.answers.append(answer.text)
        return answer

    def told(self, mobile: str, **asked: Any) -> Json:  # noqa: ANN401
        answer = self.ask(mobile, **asked)
        assert answer.status_code == 200, answer.text
        told: Json = answer.json()
        return told

    def counts(
        self,
        number: int,
        mobile: str,
        places: tuple[Area, ...] = IN_THE_VILLAGE,
        **changes: Any,  # noqa: ANN401
    ) -> Record:
        """A household with this mobile number arrives, collected by a third member."""
        sender = self.world.senders[2]
        answers = json.loads(sender.record(number).payload)["answers"]
        place = {f"{place.level}_id": str(place.id) for place in places}
        changes = {"answers": {**answers, "mobile": mobile}, "place": place, **changes}
        record = sender.record(number, **changes)
        (answer,) = sender.answers(record)
        assert answer["answer"] == "received", answer
        return record

    def kept(self) -> list[tuple[Any, ...]]:
        return self.world.rows(
            "SELECT id, member_id, device_id, number_hash, counted FROM already_counted_check"
            " ORDER BY checked_at, id"
        )

    @property
    def hash_key(self) -> SecretStr:
        key: SecretStr = self.world.app.state.settings.identifier_hash_key
        return key

    def hash_of(self, mobile: str) -> str:
        return keyed_hash(self.hash_key, mobile)

    def audited(self) -> list[tuple[Any, ...]]:
        """Every entry about a question: what happened, why, the question and who asked it."""
        return self.world.rows(
            "SELECT action, outcome, reason_code, subject_type, subject_id, detail, actor_id"
            " FROM audit_event WHERE action LIKE 'household.%' ORDER BY id"
        )

    def asked_at(
        self, *moments: datetime, by: Sender | None = None, on: uuid.UUID | None = None
    ) -> None:
        """Questions of another time. A row never changes, so it comes with its time."""
        phone = (by or self.member).phone
        with transaction(self.world.engine) as db:
            db.execute(
                text("""
                    INSERT INTO already_counted_check
                    VALUES (gen_random_uuid(), :member, :device, :moment, repeat('0', 64), false)
                """),
                [
                    {"member": phone.member_id, "device": on or phone.device_id, "moment": moment}
                    for moment in moments
                ],
            )

    def scan(self) -> list[tuple[str, str]]:
        """Where a number stands that somebody asked about, or its hash outside its own table."""
        read = {
            table: str(self.world.rows(f"SELECT to_jsonb(t)::text FROM {table} t"))
            for table in ("audit_event", "idempotency_key")
        }
        read |= {"log": self.world.log.text, "answers": str(self.answers)}
        # Anything shorter is found in a time or an ID as well.
        numbers = {number for number in self.numbers if len(number) >= 9}
        hashes = {self.hash_of(number) for number in numbers}
        return [
            (where, word)
            for where, said in {**read, "already_counted_check": str(self.kept())}.items()
            for word in (numbers | hashes if where in read else numbers)
            if word in said
        ]


@pytest.fixture
def desk(sync_world: SyncWorld) -> Iterator[Desk]:
    """After every test the log, the audit trail and the answers are searched for each number."""
    Places(sync_world.engine).load(PLACES)
    desk = Desk(sync_world)
    yield desk
    assert desk.scan() == []


def midnight_in_india(moment: datetime, days: int = 0) -> datetime:
    """At which the Indian day of this moment began, or one so many days later."""
    began = moment.astimezone(INDIAN_TIME).replace(hour=0, minute=0, second=0, microsecond=0)
    return began + timedelta(days=days)
