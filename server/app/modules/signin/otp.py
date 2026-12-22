"""The one-time code: asking for one, and using it (security.md section 1).

Six digits, five minutes, five tries, once. The server keeps only a keyed hash. A new code cancels
the one before it.
"""

import hmac
import math
import secrets
import uuid
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from pydantic import SecretStr
from sqlalchemy import Row, text
from sqlalchemy.orm import Session

from app.core import audit
from app.core.errors import ApiError
from app.core.keyed_hash import keyed_hash
from app.core.settings import ConfigTable
from app.modules.signin import limits
from app.modules.signin.limits import Asker
from app.modules.signin.sms import SmsNotSentError, SmsProvider, otp_message

LIFE_SECONDS = 300
_TRIES = 5

# A lock that lets rows refer to the member meanwhile. It makes two requests for one number wait
# for each other, so that the limits of a number are exact.
_MEMBER = text("""
    SELECT id, name, language, state, frozen FROM member WHERE mobile = :mobile
    FOR NO KEY UPDATE
""")
_CANCEL = text("""
    UPDATE otp_code SET state = 'cancelled' WHERE mobile_key = :mobile_key AND state = 'live'
""")
_ADD = text("""
    INSERT INTO otp_code
        (id, member_id, mobile_key, code_hash, expires_at, provider, install_id, address_key)
    VALUES
        (:id, :member_id, :mobile_key, :code_hash, now() + make_interval(secs => :seconds),
         :provider, :install_id, :address_key)
""")
_NEWEST = text("""
    SELECT id, code_hash, created_at, expires_at <= now() AS is_old, tries_used, state,
           install_id, verify_key
    FROM otp_code WHERE mobile_key = :mobile_key ORDER BY created_at DESC LIMIT 1
    FOR UPDATE
""")
_COUNT_TRY = text("UPDATE otp_code SET tries_used = :tries, state = :state WHERE id = :id")
_USE = text("UPDATE otp_code SET state = 'used', verify_key = :key WHERE id = :id")


@dataclass(frozen=True, slots=True)
class OtpService:
    """What the two routes share."""

    config: ConfigTable
    provider: SmsProvider
    hash_key: SecretStr
    app_hash: str | None


def eligible_member(db: Session, mobile: str) -> Row[Any] | None:
    """The member who may sign in with this number, locked until the request is over."""
    member = db.execute(_MEMBER, {"mobile": mobile}).one_or_none()
    return member if member is not None and member.state == "active" and not member.frozen else None


def refused(db: Session, action: str, mobile_key: str, code: str, **rest: Any) -> ApiError:  # noqa: ANN401
    """The refusal, after its entry in the audit trail. The entry stays; so does a counted try."""
    audit.write(db, action, outcome="refused", reason_code=code, detail={"number": mobile_key})
    return ApiError(code, keeps_work=True, **rest)


def send_code(db: Session, service: OtpService, mobile: str, asker: Asker) -> int:
    """Send a new code. Gives the seconds after which the next one may be asked for."""

    def refuse(code: str, seconds: int | None = None) -> ApiError:
        return refused(db, "otp.refused", asker.mobile_key, code, retry_after_seconds=seconds)

    reached = limits.first_reached(db, service.config, asker, limits.BEFORE_ELIGIBILITY)
    if reached:
        raise refuse(reached.answer, reached.retry_after_seconds)
    member = eligible_member(db, mobile)
    if member is None:
        raise refuse("not_invited")
    reached = limits.first_reached(db, service.config, asker, limits.OF_THE_NUMBER)
    if reached:
        raise refuse(reached.answer, reached.retry_after_seconds)
    sends, age = limits.sends_and_age(db, asker.mobile_key)
    left = limits.wait_after(service.config, sends) - age
    if sends and left > 0:
        raise refuse("otp_wait", math.ceil(left))

    code_id, code = uuid.uuid4(), f"{secrets.randbelow(10**6):06}"
    db.execute(_CANCEL, {"mobile_key": asker.mobile_key})
    db.execute(
        _ADD,
        {
            "id": code_id,
            "member_id": member.id,
            "mobile_key": asker.mobile_key,
            "code_hash": _code_hash(service, code_id, code),
            "seconds": LIFE_SECONDS,
            "provider": service.provider.name,
            "install_id": asker.install_id,
            "address_key": asker.address_key,
        },
    )
    wait = limits.wait_after(service.config, sends + 1)
    # The slow step comes before the audit row, because that takes a lock that others wait for.
    subject = ("member", member.id)
    try:
        service.provider.send(mobile, otp_message(member.language, code, service.app_hash))
    except SmsNotSentError as error:
        db.execute(_CANCEL, {"mobile_key": asker.mobile_key})
        audit.write(db, "otp.sent", subject=subject, outcome="failed", reason_code=error.reason)
        raise ApiError("try_later", retry_after_seconds=wait, keeps_work=True) from None
    audit.write(db, "otp.sent", subject=subject)
    return wait


def use_code(
    db: Session, service: OtpService, mobile_key: str, code: str, repeat: tuple[uuid.UUID, str]
) -> datetime:
    """Use up the newest code of a number, or refuse with what is wrong with it.

    Gives the time at which the code was asked for. ``repeat`` is the installation and the
    request's key: with both the same as before it is the same request once more, and not
    somebody who found out a used code.
    """
    row = db.execute(_NEWEST, {"mobile_key": mobile_key}).one_or_none()

    def refuse(answer: str, **rest: Any) -> ApiError:  # noqa: ANN401
        return refused(db, "otp.failed", mobile_key, answer, **rest)

    if row is None or row.state == "cancelled":
        raise refuse("code_expired")
    asked_at: datetime = row.created_at
    right = hmac.compare_digest(row.code_hash, _code_hash(service, row.id, code))
    if row.state == "used":
        if right and not row.is_old and (row.install_id, row.verify_key) == repeat:
            return asked_at
        raise refuse("code_used")
    if row.state == "exhausted":
        raise refuse("code_exhausted")
    if row.is_old:
        raise refuse("code_expired")
    if not right:
        left = _TRIES - (row.tries_used + 1)
        tried = {"id": row.id, "tries": _TRIES - left, "state": "live" if left else "exhausted"}
        db.execute(_COUNT_TRY, tried)
        raise refuse("code_wrong", params={"tries_left": left})
    db.execute(_USE, {"id": row.id, "key": repeat[1]})
    return asked_at


def _code_hash(service: OtpService, code_id: uuid.UUID, code: str) -> str:
    """With the row's own ID, so that the same code twice does not look the same."""
    return keyed_hash(service.hash_key, f"{code_id}:{code}")
