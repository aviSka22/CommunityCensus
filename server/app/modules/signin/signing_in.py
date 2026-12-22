"""What one sign-in does, after the code was right: everything or nothing.

Lock order: the member's row first, then the code, the phones and the sessions, the audit trail
last. The request for a code takes them in the same order.
"""

import uuid
from dataclasses import dataclass

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core import audit
from app.core.actor import Actor, acting_as
from app.modules.signin.devices import (
    Device,
    Findings,
    Held,
    Phone,
    bind_device,
    recognise_member,
)
from app.modules.signin.otp import OtpService, eligible_member, refused, use_code
from app.modules.signin.sessions import SessionService, Started, Tokens, record_end, start_session

_SET_LANGUAGE = text("""
    UPDATE member SET language = :language, updated_at = now()
    WHERE id = :id AND language <> :language
""")


@dataclass(frozen=True, slots=True)
class Attempt:
    """A code that somebody typed, for a number, and the phone on which they did."""

    mobile: str
    mobile_key: str
    code: str
    language: str
    repeat_key: str
    phone: Phone
    held: Held


@dataclass(frozen=True, slots=True)
class SignedIn:
    member_id: uuid.UUID
    name: str | None
    device: Device
    tokens: Tokens
    first_on_this_phone: bool


def sign_in(db: Session, otp: OtpService, sessions: SessionService, attempt: Attempt) -> SignedIn:
    phone, held = attempt.phone, attempt.held
    member = eligible_member(db, attempt.mobile)
    if member is None:
        raise refused(db, "otp.failed", attempt.mobile_key, "not_invited")
    asked_at = use_code(
        db, otp, attempt.mobile_key, attempt.code, (phone.install_id, attempt.repeat_key)
    )
    db.execute(_SET_LANGUAGE, {"id": member.id, "language": attempt.language})
    found = Findings()
    known_as = recognise_member(db, member.id, held, found)
    device = bind_device(db, member.id, phone, held, found)
    started = start_session(db, sessions, member.id, device.id)
    with acting_as(Actor("member", id=member.id, device_id=device.id)):
        _record(db, member.id, device, started, found)
    return SignedIn(
        known_as,
        member.name,
        device,
        started.tokens,
        # Asked of the code's own time, so that a repeat of the request gets the same answer.
        first_on_this_phone=device.created_at >= asked_at and not device.was_held,
    )


def _record(
    db: Session, member_id: uuid.UUID, device: Device, started: Started, found: Findings
) -> None:
    if found.member_refused or found.device_refused:
        audit.write(
            db,
            "signin.held_id_refused",
            subject=("member", member_id),
            outcome="refused",
            detail={"member": found.member_refused, "device": found.device_refused},
        )
    if found.member_recreated or found.device_recreated:
        audit.write(
            db,
            "signin.rows_recreated",
            subject=("member", member_id),
            detail={"member": found.member_recreated, "device": found.device_recreated},
        )
    for ended in started.ended:
        record_end(db, ended)
    for replaced in found.replaced:
        audit.write(db, "device.replaced", subject=("device", replaced))
    if found.bound:
        audit.write(db, "device.bound", subject=("device", device.id))
    if device.upload_credential is not None:
        audit.write(db, "device.credential_issued", subject=("device", device.id))
    audit.write(db, "session.started", subject=("session", started.session_id))
