"""A risky request proves that its member has just unlocked the phone (S19, ADR-0023).

A challenge is answered once. The answer fits one request only: its method, its path and its body
to the byte. Whatever comes of it, the challenge is used up.
"""

import hmac
import uuid
from typing import Annotated, Any, Literal

from fastapi import Depends, Request
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import Row, text
from sqlalchemy.orm import Session

from app.core import audit
from app.core.db import if_taken_back
from app.core.errors import ApiError
from app.core.request import asked_route
from app.core.stepup.proof import proof_of, proof_text

type _Result = Literal["accepted", "invalid", "expired"]

_CHALLENGE, _PROOF = "X-Step-Up-Challenge", "X-Step-Up-Proof"

STEP_UP_PARAMETERS: list[dict[str, Any]] = [
    {
        "name": _CHALLENGE,
        "in": "header",
        "required": True,
        "description": "The ID of a challenge that this phone has not answered yet",
        "schema": {"type": "string", "format": "uuid"},
    },
    {
        "name": _PROOF,
        "in": "header",
        "required": True,
        "description": "The phone's answer to it, for this request only: data/reference/step-up/",
        "schema": {"type": "string", "minLength": 44, "maxLength": 44},
    },
]

# A challenge from a time that is still to come was made before the clock was set back. How old
# it is nobody can say.
# The gate looked at the session before the body came, and that can take a minute. Whoever was
# switched off or lost his phone meanwhile has a session that is over, and confirms nothing more.
_FIND = text("""
    SELECT c.id, c.nonce, c.used_at IS NOT NULL AS is_used,
           c.created_at <= now() AND now() < c.expires_at AS is_fresh, d.step_up_secret
    FROM step_up_challenge c
    JOIN device d ON d.id = c.device_id
    JOIN session s ON s.id = :session_id AND s.ended_at IS NULL
    WHERE c.id = :id AND c.member_id = :member_id AND c.device_id = :device_id
""")
_USE = text("""
    UPDATE step_up_challenge SET used_at = now(), result = :result
    WHERE id = :id AND used_at IS NULL
    RETURNING id
""")


async def require_step_up(request: Request) -> uuid.UUID:
    """Refuse a request without a good proof. Gives the challenge that was answered."""
    return await run_in_threadpool(_check, request, await request.body())


StepUp = Annotated[uuid.UUID, Depends(require_step_up)]


def _check(request: Request, body: bytes) -> uuid.UUID:
    db: Session = request.state.db
    challenge_id, proof = (request.headers.get(name) for name in (_CHALLENGE, _PROOF))
    if not challenge_id or not proof:
        raise _refusal(request, "step_up_required")
    challenge = _find(request, challenge_id)
    if challenge is None:
        raise _refusal(request, "step_up_invalid")
    if challenge.is_used:
        raise _refusal(request, "step_up_replayed", challenge.id)
    if not challenge.is_fresh:
        raise _refusal(request, "step_up_expired", challenge.id, "expired")
    signed = proof_text(challenge.nonce, request.method, request.scope["raw_path"], body)
    expected = proof_of(challenge.step_up_secret, signed)
    if not hmac.compare_digest(proof.encode("latin-1"), expected):
        raise _refusal(request, "step_up_invalid", challenge.id, "invalid")
    if not _use(db, challenge.id, "accepted"):
        # Another request with the same proof came first.
        raise _refusal(request, "step_up_replayed", challenge.id)
    if_taken_back(db, lambda own: _use(own, challenge.id, "accepted"))
    answered: uuid.UUID = challenge.id
    return answered


def _find(request: Request, challenge_id: str) -> Row[Any] | None:
    """Only this member's own, given to this very phone."""
    caller = request.state.caller
    try:
        asked = uuid.UUID(challenge_id)
    except ValueError:
        return None
    db: Session = request.state.db
    whose = {
        "member_id": caller.member_id,
        "device_id": caller.device_id,
        "session_id": caller.session_id,
    }
    return db.execute(_FIND, {"id": asked, **whose}).one_or_none()


def _use(db: Session, challenge_id: uuid.UUID, result: _Result) -> bool:
    """Whether it was still unused. A second request waits here until the first is over."""
    return db.execute(_USE, {"id": challenge_id, "result": result}).one_or_none() is not None


def _refusal(
    request: Request,
    code: str,
    challenge_id: uuid.UUID | None = None,
    result: _Result | None = None,
) -> ApiError:
    """The answer. Its audit row stays, and so does the use of the challenge."""

    def write(own: Session) -> None:
        if challenge_id is not None and result is not None:
            _use(own, challenge_id, result)
        audit.write(
            own,
            "stepup.failed",
            subject=None if challenge_id is None else ("step_up_challenge", challenge_id),
            outcome="refused",
            reason_code=code,
            detail=asked_route(request),
        )

    if_taken_back(request.state.db, write)
    return ApiError(code)
