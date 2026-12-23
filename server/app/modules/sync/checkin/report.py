"""What a phone says at a check-in (sync-protocol.md section 4). None of it is proof of anything.

As when records are sent, an unknown field refuses nothing: every app ever released checks in until
the census closes.
"""

import logging
import uuid
from typing import Annotated, Literal

from pydantic import (
    AwareDatetime,
    BaseModel,
    Field,
    ValidationError,
    ValidatorFunctionWrapHandler,
    WrapValidator,
    model_validator,
)

from app.core.routes import OR_BAD_MARKER
from app.core.settings import KEYS

_logger = logging.getLogger("app.sync")

_MOST_EVENTS = 50

# What a column of the database holds, and what a number in JavaScript holds exactly.
_Number = Annotated[int, Field(ge=0, le=2**31 - 1)]
_LedgerNo = Annotated[int, Field(ge=0, le=2**53 - 1)]
_Epoch = Annotated[int, Field(ge=1, le=2**31 - 1)]
_FileNo = Annotated[int, Field(ge=1, le=2**31 - 1)]
# PostgreSQL takes no zero byte in a text.
_Short = Annotated[str, Field(max_length=100, pattern=r"^[^\x00]*$")]
_Hash = Annotated[str, Field(pattern=r"^[0-9a-f]{64}$")]


class RecordCounts(BaseModel):
    """How many households the file holds in each state and with each flag."""

    saved: _Number = Field(description="Not on the server yet")
    received: _Number
    held: _Number
    secured: _Number
    trimmed: _Number
    stuck: _Number
    change_not_sent: _Number


class HighestReceipt(BaseModel):
    """The newest receipt in the file: the highest number of its latest epoch."""

    epoch: _Epoch
    ledger_no: _LedgerNo


class KeptFile(BaseModel):
    """An earlier file of this member that was set aside (PA-47)."""

    file_no: _FileNo
    unsent: _Number


class DeclinedCount(BaseModel):
    """How many families in a village did not agree, as the total stands."""

    village_id: uuid.UUID
    count: _Number


class HeldListed(BaseModel):
    """A household that waits for a leader or a sign-in, as the phone knows it."""

    record_id: uuid.UUID
    payload_hash: _Hash


class ShownReceipt(BaseModel):
    """The receipt of a household that is due to be trimmed, as the phone keeps it."""

    record_id: uuid.UUID
    rev: Annotated[int, Field(ge=1, le=2**31 - 1)]
    payload_hash: _Hash
    ledger_no: _LedgerNo
    ledger_epoch: _Epoch
    server_time: AwareDatetime
    key_id: _Short
    signature: _Short


class StoreEventDetail(BaseModel):
    """A file that did not open, and which one."""

    reason: Literal["key_absent", "file_unreadable"]
    file_no: _FileNo


class StoreEvent(BaseModel):
    """A database file of the phone could not be opened (PA-47)."""

    event_id: uuid.UUID
    kind: Literal["store_event"]
    detail: StoreEventDetail


class FailedReceiptsDetail(BaseModel):
    """How many since the last such event."""

    count: Annotated[int, Field(ge=1, le=2**31 - 1)]


class FailedReceipts(BaseModel):
    """Receipts that did not pass the phone's checks."""

    event_id: uuid.UUID
    kind: Literal["failed_receipts"]
    detail: FailedReceiptsDetail


class TrimmedAboveFloorDetail(BaseModel):
    """Which households the phone can no longer send again."""

    record_ids: Annotated[list[uuid.UUID], Field(min_length=1, max_length=500)]


class TrimmedAboveFloor(BaseModel):
    """A restore lost households whose details this phone had removed."""

    event_id: uuid.UUID
    kind: Literal["trimmed_above_floor"]
    detail: TrimmedAboveFloorDetail


type PhoneEvent = Annotated[
    StoreEvent | FailedReceipts | TrimmedAboveFloor, Field(discriminator="kind")
]


def _those_that_can_be_read(sent: object, read: ValidatorFunctionWrapHandler) -> object:
    """One that cannot is not stored and not acknowledged. It keeps nothing else back: the phone
    needs the rest of the answer, above all what to send again after a restore.
    """
    if not isinstance(sent, list) or len(sent) > _MOST_EVENTS:
        return read(sent)
    events: list[object] = []
    for one in sent:
        try:
            events += read([one])
        except ValidationError:
            _logger.warning("phone_event_unread")
    return events


class StatusMarker(BaseModel):
    """Up to where in the ledger the phone knows the later statuses of its households."""

    epoch: _Epoch
    ledger_no: _LedgerNo


class PhoneMarkers(BaseModel):
    """What the phone has already. The answer holds only what is newer."""

    ledger_epoch: _Epoch = Field(description="Raised by verified resend instructions alone")
    secured_up_to: _LedgerNo = Field(description="0 when the phone has no marker of its epoch")
    status: StatusMarker
    forms: _LedgerNo = Field(description="As in GET /v1/reference/forms")
    places_version: _Number | None


class CheckinReport(BaseModel):
    """What one file of a member on a phone reports, and what the phone asks about."""

    app_version: _Short
    app_build: _Number
    platform: Literal["android", "ios"]
    os_version: _Short
    model: _Short
    schema_version: _Number = Field(description="The structure of the phone's database")
    byte_format: _Number
    form_version_in_use: _Number | None
    cipher_version: _Short
    rooted: bool | None = Field(description="Empty when the phone cannot tell")
    counts: RecordCounts
    highest_receipt: HighestReceipt | None = Field(description="Empty before the first receipt")
    file_id: uuid.UUID = Field(description="Made once for all files of this member on this phone")
    file_no: _FileNo = Field(description="1, and one more for each file that was set aside")
    report_counter: Annotated[int, Field(ge=1, le=2**53 - 1)] = Field(
        description="One more for each report. A report with a lower one replaces nothing"
    )
    kept_files: Annotated[list[KeptFile], Field(max_length=100)] = []
    events: Annotated[
        list[PhoneEvent],
        Field(max_length=_MOST_EVENTS, description="Those not acknowledged yet, oldest first"),
        WrapValidator(_those_that_can_be_read),
    ] = []
    held_listed: Annotated[
        list[HeldListed],
        Field(max_length=200, description="After a sign-in: the households held without one"),
    ] = []
    declined: Annotated[list[DeclinedCount], Field(max_length=2000)] = []
    free_space_mb: _Number | None
    trim_due: Annotated[
        list[ShownReceipt],
        Field(
            max_length=KEYS["checkin.trim_cap"].most,
            description="The receipts of the households whose trim time has come. What is beyond "
            "`trim_cap` is not looked at",
        ),
    ] = []
    phone_time: _Short = Field(description="The phone's clock, as it stands")
    markers: Annotated[PhoneMarkers, OR_BAD_MARKER]

    @model_validator(mode="after")
    def _each_file_once(self) -> "CheckinReport":
        numbers = [self.file_no, *(kept.file_no for kept in self.kept_files)]
        if len(set(numbers)) != len(numbers):
            raise ValueError("a file is named twice")
        return self
