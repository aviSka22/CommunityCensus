"""Sessions: starting, renewing and ending one (security.md section 2; ADR-0041).

The refresh token changes on every use. Every token that was given for the phone's last-used one
stays good until one of them is used for the first time, so a phone whose replies are lost any
number of times is never signed out. A token older than that ends the session.
"""

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from sqlalchemy import Row, text
from sqlalchemy.orm import Session

from app.core import audit
from app.core.actor import Actor, acting_as
from app.core.errors import ApiError
from app.core.routes.session_state import IDLE_DAYS, STATE_COLUMNS, refusal_of
from app.core.settings import ConfigTable
from app.core.tokens import ACCESS, REFRESH, new_token, token_hash

type RolesOf = Callable[[Session, uuid.UUID], frozenset[str]]
"""The roles that a member holds now."""

FIELD_ROLES = frozenset({"sanchalaka", "hobli_leader"})
_RETIRED_KEPT = 20

_END = text("""
    UPDATE session
    SET ended_at = now(),
        end_reason = CASE WHEN device_id = :device_id THEN 'signed_in_again'
                          ELSE 'phone_replaced' END
    WHERE member_id = :member_id AND ended_at IS NULL RETURNING id, end_reason
""")
_END_ONE = text("""
    UPDATE session SET ended_at = now(), end_reason = :reason
    WHERE id = :id AND ended_at IS NULL RETURNING id
""")
_ADD = text("""
    INSERT INTO session (id, member_id, device_id, access_hash, access_expires_at, refresh_pending)
    VALUES (:id, :member_id, :device_id, :access_hash,
            now() + make_interval(mins => :minutes), ARRAY[:refresh_hash])
""")
_OF_REFRESH_TOKEN = text(f"""
    SELECT s.id, s.member_id, s.device_id, s.refresh_used_hash, s.refresh_pending,
           s.refresh_retired, {STATE_COLUMNS}
    FROM session s
    JOIN member m ON m.id = s.member_id
    JOIN device d ON d.id = s.device_id
    WHERE s.refresh_used_hash = :hash
       OR s.refresh_pending @> ARRAY[CAST(:hash AS text)]
       OR s.refresh_retired @> ARRAY[CAST(:hash AS text)]
    FOR UPDATE OF s
""")  # noqa: S608 - joined from texts of this program only
_RENEW = text("""
    UPDATE session
    SET access_hash = :access_hash, access_expires_at = now() + make_interval(mins => :minutes),
        refresh_used_hash = :used, refresh_pending = :pending, refresh_retired = :retired,
        refresh_last_used_at = now()
    WHERE id = :id
""")


def no_roles(_db: Session, _member_id: uuid.UUID) -> frozenset[str]:
    """Until S22 can tell."""
    return frozenset()


@dataclass(frozen=True, slots=True)
class SessionService:
    config: ConfigTable
    roles_of: RolesOf


@dataclass(frozen=True, slots=True)
class Tokens:
    access_token: str
    access_expires_in: int
    refresh_token: str


@dataclass(frozen=True, slots=True)
class Ended:
    session_id: uuid.UUID
    reason: str


@dataclass(frozen=True, slots=True)
class Started:
    session_id: uuid.UUID
    tokens: Tokens
    ended: list[Ended]


def access_minutes(db: Session, service: SessionService, member_id: uuid.UUID) -> int:
    """Long for those who only collect, short for everyone else, for a mix and for no role."""
    roles = service.roles_of(db, member_id)
    field_only = bool(roles) and roles <= FIELD_ROLES
    return service.config.integer(
        "access_token_minutes_field" if field_only else "access_token_minutes_senior"
    )


def start_session(
    db: Session, service: SessionService, member_id: uuid.UUID, device_id: uuid.UUID
) -> Started:
    """The member's one live session. An earlier one ends."""
    whose = {"member_id": member_id, "device_id": device_id}
    ended = [Ended(row.id, row.end_reason) for row in db.execute(_END, whose)]
    tokens = _new_tokens(access_minutes(db, service, member_id))
    session_id = uuid.uuid4()
    db.execute(
        _ADD,
        {
            **whose,
            "id": session_id,
            "access_hash": token_hash(tokens.access_token),
            "minutes": tokens.access_expires_in // 60,
            "refresh_hash": token_hash(tokens.refresh_token),
        },
    )
    return Started(session_id, tokens, ended)


def renew_session(db: Session, service: SessionService, refresh_token: str) -> Tokens:
    hashed = token_hash(refresh_token)
    asked = {"hash": hashed, "idle_days": service.config.integer(IDLE_DAYS)}
    session = db.execute(_OF_REFRESH_TOKEN, asked).one_or_none()
    refusal = "session_expired" if session is None else refusal_of(session)
    if session is None or refusal is not None:
        raise ApiError(refusal or "session_expired")
    if hashed in session.refresh_retired:
        _end_for_reuse(db, session)
        raise ApiError("session_expired", keeps_work=True)

    tokens = _new_tokens(access_minutes(db, service, session.member_id))
    pending, retired = list(session.refresh_pending), list(session.refresh_retired)
    if hashed in pending:
        # Its first use. Whatever else was given with it, or before it, is over.
        others = [token for token in pending if token != hashed]
        retired += [*([session.refresh_used_hash] if session.refresh_used_hash else []), *others]
        pending = []
    # The oldest is let go of, not retired: its reply was lost, and to end a session for a token
    # that nobody saw would punish the phone.
    most = service.config.integer("refresh_pending_max")
    pending = [*pending, token_hash(tokens.refresh_token)][-most:]
    db.execute(
        _RENEW,
        {
            "id": session.id,
            "access_hash": token_hash(tokens.access_token),
            "minutes": tokens.access_expires_in // 60,
            "used": hashed,
            "pending": pending,
            "retired": retired[-_RETIRED_KEPT:],
        },
    )
    return tokens


def end_session(db: Session, session_id: uuid.UUID, reason: str) -> None:
    """Ending one that is over already changes nothing."""
    if db.execute(_END_ONE, {"id": session_id, "reason": reason}).scalar() is not None:
        record_end(db, Ended(session_id, reason))


def record_end(db: Session, ended: Ended) -> None:
    audit.write(
        db, "session.ended", subject=("session", ended.session_id), reason_code=ended.reason
    )


def _end_for_reuse(db: Session, session: Row[Any]) -> None:
    db.execute(_END_ONE, {"id": session.id, "reason": "token_reuse"})
    with acting_as(Actor("member", id=session.member_id, device_id=session.device_id)):
        audit.write(db, "session.token_reuse", subject=("session", session.id), outcome="refused")


def _new_tokens(minutes: int) -> Tokens:
    return Tokens(new_token(ACCESS), minutes * 60, new_token(REFRESH))
