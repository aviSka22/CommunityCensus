"""Sending, and the check-in that follows it (sync-protocol.md section 4)."""

import uuid
from dataclasses import asdict
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import Request, Response
from pydantic import AwareDatetime, BaseModel, Field

from app.core.errors import ApiError, ErrorField, ErrorResponse
from app.core.instants import as_utc_text
from app.core.routes import Db, declare, gated_router
from app.core.settings import KEYS
from app.modules.sync import faults
from app.modules.sync.batch import Answer, BatchHandler, Item
from app.modules.sync.checkin import CheckIn, CheckinAnswer, CheckinReport, assemble
from app.modules.sync.receipts import Receipt

router = gated_router("/sync", "sync")

_LARGEST_BODY = 6 * 1024 * 1024
# Every list of a report at its longest fits.
_LARGEST_REPORT = 3 * 1024 * 1024
# What the column of the revision holds.
_LARGEST_REVISION = 2**31 - 1

_STATES = "Switched off, locked, or signed in on another phone, and no upload credential"


# Unlike elsewhere an unknown field refuses nothing: every app ever released sends its records
# until the census closes, whichever version of the server it meets.
class SentRecord(BaseModel):
    """One revision of a household, exactly as the phone wrote it down at Save."""

    record_id: uuid.UUID
    rev: Annotated[int, Field(ge=1, le=_LARGEST_REVISION)]
    payload_hash: Annotated[
        str, Field(pattern=r"^[0-9a-f]{64}$", description="SHA-256 of the bytes")
    ]
    payload: str = Field(description="The bytes, in base64")


class RecordBatch(BaseModel):
    """The oldest records that wait, each in its latest revision."""

    # The handler asks the setting. Nothing may come with more than the setting could ever allow:
    # each bad item is named in the answer, and a list of empty ones costs a phone next to nothing.
    items: Annotated[
        list[SentRecord],
        Field(
            min_length=1,
            max_length=KEYS["sync_max_items"].most,
            description="20 at most, unless a setting allows more",
        ),
    ]


class SignedReceipt(BaseModel):
    """The server's word that it holds these bytes. It never expires."""

    record_id: uuid.UUID
    rev: int
    payload_hash: str
    ledger_no: int
    ledger_epoch: int
    server_time: str = Field(
        description="As it stands in the signed text, with six decimals",
        examples=["2026-01-31T18:30:00.000000Z"],
    )
    key_id: str
    signature: str = Field(description="Ed25519, in base64")


class RecordAnswer(BaseModel):
    """What became of one record. Nothing is refused for what it says."""

    record_id: uuid.UUID
    answer: Literal["received", "held", "already_held", "try_later"]
    reason: str | None = Field(
        default=None,
        description="Why it is held, or why it is to be sent again. New ones may be added.",
        examples=[
            "not_bound_phone", "member_inactive", "no_live_sign_in", "unreadable",
            "hash_mismatch", "too_large", "sign_in", "busy",
        ],
    )  # fmt: skip
    receipt: SignedReceipt | None = Field(default=None, description="Not with try_later")
    original_answer: Literal["received", "held"] | None = Field(
        default=None,
        description="With already_held, and only to the member who sent it first: that answer",
    )
    hold_reason: str | None = Field(
        default=None,
        description="With original_answer: why the first copy was held, if it was",
    )
    retry_after_seconds: int | None = Field(default=None, description="With busy")


class BatchAnswer(BaseModel):
    """One answer for each record, in the order in which they were sent."""

    server_time: AwareDatetime
    items: list[RecordAnswer]


@router.post(
    "/batch",
    response_model=BatchAnswer,
    response_model_exclude_none=True,
    responses={
        401: {"model": ErrorResponse, "description": "No live session and no upload credential"},
        403: {"model": ErrorResponse, "description": _STATES},
    },
)
@declare(
    "device-upload",
    write=True,
    repeat="natural",
    repeat_reason="The record's ID is the key: a repeat gets the receipt of the first copy.",
    no_audit_reason="Each stored record is a ledger entry with its member as the actor. What is "
    "out of order is written as sync.hash_mismatch, sync.identity_mismatch, "
    "sync.already_held_alert or sync.unreadable.",
    largest_body=_LARGEST_BODY,
)
def send_batch(request: Request, sent: RecordBatch) -> BatchAnswer | Response:
    """Store records and sign for each. One that cannot be stored now never fails the others."""
    state = request.app.state
    if len(sent.items) > state.config_table.integer("sync_max_items"):
        raise ApiError(
            "invalid_request", fields=[ErrorField(path="body.items", reason="out_of_range")]
        )
    handler = BatchHandler(
        state.engine,
        state.config_table,
        state.receipt_signer,
        request.state.caller,
        waiting_since=request.state.waiting_since,
    )
    items = [Item(one.record_id, one.rev, one.payload_hash, one.payload) for one in sent.items]
    if state.settings.fault_switches_enabled:
        return faults.answer_batch(handler, items, _reply)
    return _reply(handler.handle(items))


def _reply(answers: list[Answer]) -> BatchAnswer:
    return BatchAnswer(
        server_time=datetime.now(UTC),
        items=[
            RecordAnswer(
                record_id=answer.record_id,
                answer=answer.answer,
                reason=answer.reason,
                receipt=None if answer.receipt is None else _signed(answer.receipt),
                original_answer=answer.original_answer,
                hold_reason=answer.hold_reason,
                retry_after_seconds=answer.retry_after_seconds,
            )
            for answer in answers
        ],
    )


def _signed(receipt: Receipt) -> SignedReceipt:
    return SignedReceipt(**asdict(receipt) | {"server_time": as_utc_text(receipt.server_time)})


@router.post(
    "/checkin",
    response_model=CheckinAnswer,
    response_model_exclude_unset=True,
    responses={
        400: {"model": ErrorResponse, "description": "A marker is none: ask with the lowest ones"},
        401: {"model": ErrorResponse, "description": "No live session and no upload credential"},
        403: {"model": ErrorResponse, "description": _STATES},
    },
)
@declare(
    "device-upload",
    write=True,
    repeat="natural",
    repeat_reason="A report replaces only one with a lower counter, and an event is stored once by "
    "its ID. The answer is worked out afresh.",
    no_audit_reason="The row of device_report and those of phone_event are its record. A receipt "
    "for a lost entry is written as ledger.behind_phone.",
    largest_body=_LARGEST_REPORT,
)
def check_in(request: Request, db: Db, report: CheckinReport) -> BaseModel:
    """Report how a phone stands, and hear what is new for its households."""
    state = request.app.state
    asked = CheckIn(db, request.state.caller, report, state.config_table, state.receipt_signer)
    if state.settings.fault_switches_enabled:
        return faults.answer_check_in(state.engine, asked)
    return assemble(asked)
