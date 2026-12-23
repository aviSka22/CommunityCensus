"""The route on which a phone asks whether a number is counted already."""

import datetime as dt
import uuid
from typing import Annotated, Literal

from fastapi import Request
from pydantic import BaseModel, ConfigDict, Field

from app.core.areas import names
from app.core.errors import ErrorResponse
from app.core.instants import INDIAN_TIME
from app.core.routes import Db, declare, gated_router
from app.modules.quality.already_counted.service import Question, answer

router = gated_router("/households", "households")

_LEFT = Field(description="Questions that this member still has today")


class NumberQuestion(BaseModel):
    """The number that a family gave, before the family is entered."""

    model_config = ConfigDict(extra="forbid")

    check_id: uuid.UUID = Field(
        description="Made by the phone for this one question. Sent again with the same number, it "
        "is the same question and is not counted again"
    )
    # Checked by the service, because a refusal of it is told in the audit trail as well.
    mobile: str = Field(
        description="Ten digits, without the country code",
        json_schema_extra={"pattern": "^[0-9]{10}$"},
    )


class CountedAlready(BaseModel):
    """There is such a household. Of the earliest, and nothing more than this."""

    counted: Literal[True]
    taluk_id: uuid.UUID
    taluk_name_kn: str | None = Field(description="Empty when this server does not know the taluk")
    taluk_name_en: str | None
    date: dt.date = Field(description="The day in India on which it was collected")
    checks_left: Annotated[int, _LEFT]


class NotCounted(BaseModel):
    """No household has this number, as far as this server knows."""

    counted: Literal[False]
    checks_left: Annotated[int, _LEFT]


@router.post(
    "/already-counted",
    responses={
        400: {"model": ErrorResponse, "description": "The number does not have ten digits"},
        409: {"model": ErrorResponse, "description": "The ID was sent with another number"},
        429: {"model": ErrorResponse, "description": "The member has no question left today"},
        503: {"model": ErrorResponse, "description": "The database is out of reach"},
    },
)
@declare(
    "member",
    write=True,
    repeat="natural",
    repeat_reason="A repeat finds the row with its ID, gets the answer again and is not counted "
    "again. A stored first answer would keep a hash of the number for longer than seven days.",
    audit="household.already_counted_checked",
)
def already_counted(request: Request, db: Db, asked: NumberQuestion) -> CountedAlready | NotCounted:
    """Whether a family with this number is counted already: yes or no, a taluk and a date."""
    caller, state = request.state.caller, request.app.state
    question = Question(
        check_id=asked.check_id,
        member_id=caller.member_id,
        device_id=caller.device_id,
        mobile=asked.mobile,
        asked_at=dt.datetime.now(dt.UTC),
    )
    found = answer(
        db,
        question,
        hash_key=state.settings.identifier_hash_key,
        daily_limit=state.config_table.integer("already_counted_daily_limit"),
    )
    if found.earliest is None:
        return NotCounted(counted=False, checks_left=found.checks_left)
    taluk_id = found.earliest.taluk_id
    taluk = names(db, [taluk_id]).get(taluk_id)
    return CountedAlready(
        counted=True,
        taluk_id=taluk_id,
        taluk_name_kn=taluk and taluk.kn,
        taluk_name_en=taluk and taluk.en,
        date=found.earliest.collected_at.astimezone(INDIAN_TIME).date(),
        checks_left=found.checks_left,
    )
