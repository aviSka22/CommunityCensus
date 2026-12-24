"""A challenge: 32 random bytes that one member on one phone can answer once, for two minutes."""

import math
import secrets
import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.settings import ConfigTable

NONCE_BYTES = 32

# The lock makes two requests of one phone wait for each other, so that the limit is exact. A session
# that ended while its request was on the way gets none: it would count for the next one.
_PHONE = text("""
    SELECT d.step_up_secret IS NOT NULL AND s.ended_at IS NULL
    FROM session s JOIN device d ON d.id = s.device_id
    WHERE s.id = :session_id
    FOR NO KEY UPDATE OF d
""")
# It counts from the sign-in with a code on. Whoever used it up with a stolen token has lost his
# session by the next one, and the member can confirm again at once.
_WAIT = text("""
    SELECT extract(epoch FROM c.created_at + interval '1 hour' - now())
    FROM session s JOIN step_up_challenge c ON c.device_id = s.device_id
    WHERE s.id = :session_id
      AND c.created_at > now() - interval '1 hour' AND c.created_at >= s.created_at
    ORDER BY c.created_at DESC OFFSET :skipped LIMIT 1
""")
_ADD = text("""
    INSERT INTO step_up_challenge (id, member_id, device_id, nonce, expires_at)
    VALUES (:id, :member_id, :device_id, :nonce, now() + make_interval(secs => :seconds))
    RETURNING expires_at
""")


@dataclass(frozen=True, slots=True)
class Challenge:
    id: uuid.UUID
    nonce: bytes
    expires_at: datetime


def new_challenge(
    db: Session,
    config: ConfigTable,
    *,
    member_id: uuid.UUID,
    device_id: uuid.UUID,
    session_id: uuid.UUID,
) -> Challenge:
    """For a phone that has registered its secret, and not more often than the limit says."""
    if not db.execute(_PHONE, {"session_id": session_id}).scalar_one():
        raise ApiError("step_up_not_registered")
    # Until the oldest of the newest so many is an hour old.
    skipped = config.integer("step_up_challenges_per_hour") - 1
    wait = db.execute(_WAIT, {"session_id": session_id, "skipped": skipped}).scalar()
    if wait is not None:
        raise ApiError("too_many_challenges", retry_after_seconds=max(1, math.ceil(wait)))
    challenge_id, nonce = uuid.uuid4(), secrets.token_bytes(NONCE_BYTES)
    expires_at = db.execute(
        _ADD,
        {
            "id": challenge_id,
            "member_id": member_id,
            "device_id": device_id,
            "nonce": nonce,
            "seconds": config.integer("step_up_challenge_seconds"),
        },
    ).scalar_one()
    return Challenge(challenge_id, nonce, expires_at)
