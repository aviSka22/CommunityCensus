"""What became of the member's households after they came."""

import uuid

from pydantic import BaseModel, Field

from app.modules.sync.checkin.part import CheckIn, Part
from app.modules.sync.checkin.report import StatusMarker
from app.modules.sync.status_events import LaterStatus, Position, statuses_after


class RecordStatusAnswer(BaseModel):
    """The newest status of one household, and the ledger entry that it comes from."""

    record_id: uuid.UUID
    status: LaterStatus
    reason_code: str | None
    ledger_no: int


class RecordStatuses(BaseModel):
    statuses: list[RecordStatusAnswer] | None = Field(
        default=None, description="Those after the phone's status marker, the oldest first"
    )
    status_marker: StatusMarker | None = Field(
        default=None, description="The phone's next one, once it has stored these"
    )
    statuses_more: bool | None = Field(
        default=None, description="Check in again at once for the rest"
    )


def _settle(check_in: CheckIn) -> RecordStatuses:
    known = check_in.report.markers.status
    page = statuses_after(
        check_in.db,
        check_in.uploader.member_id,
        Position(known.epoch, known.ledger_no),
        check_in.ledger.head,
        check_in.config.integer("checkin.status_page"),
    )
    return RecordStatuses(
        statuses=[
            RecordStatusAnswer(
                record_id=one.record_id,
                status=one.status,
                reason_code=one.reason_code,
                ledger_no=one.ledger_no,
            )
            for one in page.statuses
        ],
        status_marker=StatusMarker(epoch=page.upto.epoch, ledger_no=page.upto.ledger_no),
        statuses_more=page.more,
    )


PART = Part(RecordStatuses, _settle)
