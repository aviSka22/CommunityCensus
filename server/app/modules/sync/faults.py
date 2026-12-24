"""Fault switches: a test server that fails on purpose, for the tests of sending (S09).

The switches and their route exist only where ``FAULT_SWITCHES_ENABLED`` is true, and live refuses
to start with that. A switch changes only the answer that a phone gets. What is stored is always
the truth, the receipt too.

The switches stand in one row of the ``config`` table. A stack may run several processes of the
server, and its database is the one thing that all of them share: a switch that one of them was
asked to set works in every one, and a count of one is used up by exactly one request.
"""

import base64
import hashlib
import secrets
import time
import uuid
from collections.abc import Callable, Mapping, Sequence
from dataclasses import asdict, dataclass, replace
from datetime import timedelta
from functools import cached_property
from typing import Annotated, Literal, NoReturn, Self, override

from fastapi import Response, status
from pydantic import BaseModel, ConfigDict, Field, SecretStr, TypeAdapter, model_validator
from sqlalchemy import Engine, text
from sqlalchemy.orm import Session
from starlette.types import Receive, Scope, Send

from app.core import audit
from app.core.db import transaction
from app.core.errors import ApiError
from app.core.routes import Db, declare, gated_router
from app.modules.sync.batch import Answer, BatchHandler, Item
from app.modules.sync.checkin import CheckIn, assemble
from app.modules.sync.checkin.part import Ledger
from app.modules.sync.receipts import Receipt, ReceiptSigner

router = gated_router("/test", "test")

type Fault = Literal[
    "fail_before_commit",
    "drop_reply_after_commit",
    "delay",
    "busy",
    "http_500",
    "corrupt_signature",
    "wrong_receipt_hash",
    "wrong_receipt_id",
    "unknown_key",
    "old_epoch",
    "cut_after_answers",
    "item_try_later",
    "server_time_offset_days",
]

_KEY = "test.fault_switches"
_WRITE = text("""
    INSERT INTO config (key, value, value_type, description, updated_by)
    VALUES (:key, to_jsonb(CAST(:switches AS text)), 'text', 'Failures of a test server', 'test')
    ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now()
""")
# One request at a time counts them down.
_READ = text("SELECT value FROM config WHERE key = :key FOR UPDATE")
_CODE_OF_PHONE = text("SELECT device_code FROM device WHERE id = :id")

_GOES_WITH: Mapping[str, Fault] = {
    "after_answers": "cut_after_answers",
    "delay_ms": "delay",
    "record_ids": "item_try_later",
    "reason": "item_try_later",
    "days": "server_time_offset_days",
}


class Switch(BaseModel):
    """One way to fail, and for how many requests that send records.

    device_code: only the requests of this phone fail and are counted.
    after_answers: with ``cut_after_answers``, how many records are handled and answered.
    delay_ms: with ``delay``, how long the answer waits.
    record_ids and reason: with ``item_try_later``, the records that are not taken, and why. The
        others in the request are. Only a request with one of these records is counted.
    days: with ``server_time_offset_days``, which is for check-ins and is used up by them alone:
        by how many days the time in the answer is ahead, so that nobody has to wait for a trim.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    name: Fault
    count: Annotated[int, Field(ge=1, le=1000)]
    device_code: Annotated[str | None, Field(max_length=10)] = None
    after_answers: Annotated[int | None, Field(ge=0, le=20)] = None
    delay_ms: Annotated[int | None, Field(ge=1, le=120_000)] = None
    record_ids: Annotated[frozenset[uuid.UUID] | None, Field(min_length=1, max_length=20)] = None
    reason: Literal["busy", "hash_mismatch", "sign_in", "too_large"] | None = None
    days: Annotated[int | None, Field(ge=1, le=3650)] = None

    @model_validator(mode="after")
    def _has_what_goes_with_it(self) -> Self:
        for field, name in _GOES_WITH.items():
            if (getattr(self, field) is not None) != (self.name == name):
                raise ValueError(f"{field} goes with {name}")
        return self

    def is_for(self, phone: str, items: Sequence[Item] | None) -> bool:
        """items: what the request sends. None: it is a check-in."""
        if self.device_code not in {None, phone} or (items is None) != (self.days is not None):
            return False
        return self.record_ids is None or any(
            item.record_id in self.record_ids for item in items or []
        )


_SWITCHES = TypeAdapter(list[Switch])


class Faults(BaseModel):
    """All the switches that are to be on. Whatever else was on goes off."""

    model_config = ConfigDict(extra="forbid")

    switches: Annotated[list[Switch], Field(max_length=20)]


@router.put("/faults", status_code=status.HTTP_204_NO_CONTENT)
@declare(
    "public",
    write=True,
    repeat="natural",
    repeat_reason="Setting the same switches twice is the same.",
    audit="test.faults_set",
    test_only=True,
)
def set_faults(db: Db, asked: Faults) -> Response:
    """Fail as asked, for the next requests that send records."""
    return _set(db, asked.switches)


@router.delete("/faults", status_code=status.HTTP_204_NO_CONTENT)
@declare(
    "public",
    write=True,
    repeat="natural",
    repeat_reason="Every switch goes off, whether or not one was on.",
    audit="test.faults_set",
    test_only=True,
)
def clear_faults(db: Db) -> Response:
    """Fail no more."""
    return _set(db, [])


def _set(db: Session, switches: list[Switch]) -> Response:
    _write(db, switches)
    audit.write(db, "test.faults_set", detail={"switches": len(switches)})
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _write(db: Session, switches: list[Switch]) -> None:
    kept = _SWITCHES.dump_json(switches, exclude_none=True).decode()
    db.execute(_WRITE, {"key": _KEY, "switches": kept})


def _take(
    engine: Engine, device_id: uuid.UUID, items: Sequence[Item] | None
) -> Mapping[Fault, Switch]:
    """What goes wrong with this request. Of several switches of one name the first counts."""
    with transaction(engine) as db:
        kept = db.execute(_READ, {"key": _KEY}).scalar()
        switches = _SWITCHES.validate_json(kept or "[]")
        if not switches:
            return {}
        phone = db.execute(_CODE_OF_PHONE, {"id": device_id}).scalar_one()
        taken: dict[Fault, Switch] = {}
        for switch in switches:
            if switch.is_for(phone, items):
                taken.setdefault(switch.name, switch)
        left = [
            switch.model_copy(update={"count": switch.count - 1})
            if taken.get(switch.name) is switch
            else switch
            for switch in switches
        ]
        _write(db, [switch for switch in left if switch.count > 0])
        return taken


def answer_batch[Reply: BaseModel](
    handler: BatchHandler, items: Sequence[Item], reply: Callable[[list[Answer]], Reply]
) -> Reply | Response:
    """What a phone gets for its records from a server whose switches may be on."""
    on = _take(handler.engine, handler.uploader.device_id, items)
    if "http_500" in on:
        raise ApiError("internal_error")
    if "fail_before_commit" in on:
        handler = replace(handler, before_commit=_fail)
    cut = on.get("cut_after_answers")
    if cut is not None:
        items = items[: cut.after_answers]

    answers = _answers(handler, items, on)

    delay = on.get("delay")
    if delay is not None and delay.delay_ms is not None:
        time.sleep(delay.delay_ms / 1000)
    said = reply(
        [
            answer
            if answer.receipt is None
            else replace(answer, receipt=_spoiled(answer.receipt, on, handler.signer))
            for answer in answers
        ]
    )
    whole = said.model_dump_json(exclude_none=True).encode()
    if "drop_reply_after_commit" in on:
        return _CutReply(whole, sent=b"")
    if cut is not None:
        # The answers to what was handled, and there it breaks off: their list stays open.
        return _CutReply(whole, sent=whole.removesuffix(b"]}"))
    return said


def answer_check_in(engine: Engine, check_in: CheckIn) -> BaseModel:
    """What a phone hears from a server whose clock may be ahead. What is stored has the time."""
    ahead = _take(engine, check_in.uploader.device_id, None).get("server_time_offset_days")
    if ahead is not None and ahead.days is not None:
        check_in = _Ahead(
            check_in.db, check_in.uploader, check_in.report, check_in.config, check_in.signer,
            by=timedelta(days=ahead.days),
        )  # fmt: skip
    return assemble(check_in)


@dataclass(frozen=True)
class _Ahead(CheckIn):
    """A check-in on a later day. The signed list of its answer is of that day too."""

    by: timedelta

    @cached_property
    @override
    def ledger(self) -> Ledger:
        as_it_is = super().ledger
        return replace(as_it_is, now=as_it_is.now + self.by)


def _fail() -> NoReturn:
    raise ApiError("internal_error")


def _answers(
    handler: BatchHandler, items: Sequence[Item], on: Mapping[Fault, Switch]
) -> list[Answer]:
    """In the order of the records. Those that are not taken are not even looked at."""
    not_taken: dict[uuid.UUID, str] = {}
    later = on.get("item_try_later")
    if later is not None and later.record_ids is not None and later.reason is not None:
        not_taken = dict.fromkeys(later.record_ids, later.reason)
    if "busy" in on:
        not_taken = {item.record_id: "busy" for item in items}
    taken = iter(handler.handle([item for item in items if item.record_id not in not_taken]))
    return [
        _try_later(handler, item, not_taken[item.record_id])
        if item.record_id in not_taken
        else next(taken)
        for item in items
    ]


def _try_later(handler: BatchHandler, item: Item, reason: str) -> Answer:
    """As the handler says it: only a busy server names a time."""
    wait = handler.config.integer("sync_busy_retry_seconds") if reason == "busy" else None
    return Answer(
        record_id=item.record_id, answer="try_later", reason=reason, retry_after_seconds=wait
    )


# Nobody trusts it: it is made anew whenever a server starts.
_STRANGER = ReceiptSigner(SecretStr(base64.b64encode(secrets.token_bytes(32)).decode()))


def _spoiled(receipt: Receipt, on: Mapping[Fault, Switch], signer: ReceiptSigner) -> Receipt:
    """The receipt with exactly what the switches name wrong in it. All else holds, so that one
    check of the phone, and not another before or after it, has to find it.
    """
    signed = asdict(receipt)
    del signed["key_id"], signed["signature"]
    if "wrong_receipt_hash" in on:
        signed["payload_hash"] = hashlib.sha256(b"another household").hexdigest()
    if "wrong_receipt_id" in on:
        signed["record_id"] = uuid.uuid4()
    if "old_epoch" in on:
        signed["ledger_epoch"] -= 1
    spoiled = (_STRANGER if "unknown_key" in on else signer).receipt(**signed)
    if "corrupt_signature" in on:
        first, *rest = base64.b64decode(spoiled.signature)
        wrong = base64.b64encode(bytes([first ^ 1, *rest])).decode()
        spoiled = replace(spoiled, signature=wrong)
    return spoiled


class _CutReply(Response):
    """A reply that breaks off, as when the network goes in the middle of it."""

    def __init__(self, whole: bytes, *, sent: bytes) -> None:
        super().__init__(whole, media_type="application/json")
        self._sent = sent

    @override
    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        # The headers promise the whole. No last message follows the part, so the web server
        # closes the connection.
        await send(
            {
                "type": "http.response.start",
                "status": self.status_code,
                "headers": self.raw_headers,
            }
        )
        await send({"type": "http.response.body", "body": self._sent, "more_body": True})
