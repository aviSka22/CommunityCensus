"""Is a household with this mobile number counted already?

A member can ask this about anybody's number. So the answer is yes or no, a taluk and a date, and
never who or where; there are only so many questions a day; and each one, answered or refused, is
in the audit trail. The number is kept nowhere: only its keyed hash, for seven days.
"""

import math
import re
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from pydantic import SecretStr
from sqlalchemy import Row, text
from sqlalchemy.orm import Session

from app.core import audit
from app.core.errors import ApiError
from app.core.instants import INDIAN_TIME
from app.core.keyed_hash import keyed_hash

_TEN_DIGITS = re.compile(r"[0-9]{10}")

# The questions of one member wait for each other, or two at once could both be the day's last.
# Other rows may refer to the member meanwhile, so no household that arrives has to wait.
_ONE_AT_A_TIME = text("SELECT FROM member WHERE id = :member_id FOR NO KEY UPDATE")
_ASKED_BEFORE = text("""
    SELECT member_id, number_hash, counted FROM already_counted_check WHERE id = :check_id
""")
_ASKED_TODAY = text("""
    SELECT count(*) FROM already_counted_check
    WHERE member_id = :member_id AND checked_at >= :midnight
""")
_EARLIEST = text("""
    SELECT taluk_id, collected_at FROM household
    WHERE mobile = :mobile AND status IN ('active', 'held')
    ORDER BY collected_at, id LIMIT 1
""")
_REMEMBER = text("""
    INSERT INTO already_counted_check (id, member_id, device_id, checked_at, number_hash, counted)
    VALUES (:check_id, :member_id, :device_id, :asked_at, :number_hash, :counted)
    ON CONFLICT (id) DO NOTHING RETURNING id
""")


@dataclass(frozen=True, slots=True)
class Question:
    """What a member asks. The phone makes the ID, and sends it again when no answer came."""

    check_id: uuid.UUID
    member_id: uuid.UUID
    device_id: uuid.UUID
    # As it came: whatever the member typed.
    mobile: str
    asked_at: datetime


@dataclass(frozen=True, slots=True)
class Answer:
    # The first household with this number: its taluk, and when it was collected.
    earliest: Row[Any] | None
    # Questions that the member still has today.
    checks_left: int


def answer(db: Session, question: Question, *, hash_key: SecretStr, daily_limit: int) -> Answer:
    """Answer and count the question. A repeat is answered again and not counted again."""
    if not _TEN_DIGITS.fullmatch(question.mobile):
        raise _refused(db, question, "bad_number")
    number_hash = keyed_hash(hash_key, question.mobile)
    of_member = {"member_id": question.member_id}
    db.execute(_ONE_AT_A_TIME, of_member)
    before = db.execute(_ASKED_BEFORE, {"check_id": question.check_id}).one_or_none()
    same = (question.member_id, number_hash)
    if before is not None and (before.member_id, before.number_hash) != same:
        raise _refused(db, question, "repeat_key_reused")

    midnight = question.asked_at.astimezone(INDIAN_TIME).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    used: int = db.execute(_ASKED_TODAY, {**of_member, "midnight": midnight}).scalar_one()
    if before is None and used >= daily_limit:
        until_tomorrow = midnight + timedelta(days=1) - question.asked_at
        seconds = math.ceil(until_tomorrow.total_seconds())
        raise _refused(db, question, "limit_reached", retry_after_seconds=seconds)

    # What was no stays no. A yes says what is so now, and nothing of a family that is gone.
    earliest = None
    if before is None or before.counted:
        earliest = db.execute(_EARLIEST, {"mobile": question.mobile}).one_or_none()
    if before is None:
        used += 1
        given = {
            **of_member,
            "check_id": question.check_id,
            "device_id": question.device_id,
            "asked_at": question.asked_at,
            "number_hash": number_hash,
            "counted": earliest is not None,
        }
        if db.execute(_REMEMBER, given).one_or_none() is None:
            # Another member's question took the ID at this very moment.
            raise _refused(db, question, "repeat_key_reused")
    audit.write(
        db,
        "household.already_counted_checked",
        subject=("already_counted_check", question.check_id),
        detail={"counted": earliest is not None},
    )
    return Answer(earliest, max(0, daily_limit - used))


def _refused(
    db: Session, question: Question, code: str, *, retry_after_seconds: int | None = None
) -> ApiError:
    """The refusal, after its entry in the audit trail, which stays."""
    audit.write(
        db,
        "household.already_counted_refused",
        subject=("already_counted_check", question.check_id),
        outcome="refused",
        reason_code=code,
    )
    return ApiError(code, keeps_work=True, retry_after_seconds=retry_after_seconds)
