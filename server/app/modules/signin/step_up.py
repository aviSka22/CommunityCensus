"""What a phone needs before it can confirm: a secret of its own, and a challenge each time.

The check itself is ``app/core/stepup``, which the risky routes ask.
"""

import base64
import uuid
from typing import Annotated

from fastapi import Body, Request
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import text

from app.core import audit
from app.core.db import if_taken_back
from app.core.errors import ApiError, ErrorResponse
from app.core.request import asked_route
from app.core.routes import Db, declare, gated_router
from app.core.stepup import StepUp, new_challenge

router = gated_router("", "signin")
probe_router = gated_router("", "test")

SECRET_BYTES = 32

# A session begins only with a one-time code, and renewing it changes nothing here. One that began
# in a time still to come did so before the clock was set back, and nobody can say how long ago.
# One that is over by now, because its request was a minute on the way, would put its old secret
# in the place of the one that the next sign-in has brought.
_PHONE = text("""
    SELECT d.step_up_secret IS NOT NULL AS has_one,
           s.ended_at IS NULL AND s.created_at <= now()
               AND s.created_at >= now() - make_interval(mins => :minutes) AS has_just_signed_in
    FROM session s JOIN device d ON d.id = s.device_id
    WHERE s.id = :session_id
    FOR NO KEY UPDATE OF d
""")
_KEEP = text("""
    UPDATE device SET step_up_secret = :secret, step_up_registered_at = now() WHERE id = :device_id
    RETURNING step_up_registered_at
""")


class StepUpSecret(BaseModel):
    """What the phone keeps where only an unlock reaches it."""

    model_config = ConfigDict(extra="forbid")

    secret: SecretStr = Field(description="32 random bytes, in base64")


class StepUpRegistered(BaseModel):
    """This phone can confirm from now on."""

    registered_at: AwareDatetime


class StepUpChallenge(BaseModel):
    """To be answered once, and soon."""

    challenge_id: uuid.UUID
    nonce: str = Field(description="32 bytes in base64")
    expires_at: AwareDatetime = Field(description="By the clock of the server")


class ProbeAnswer(BaseModel):
    """The proof was good."""

    ok: bool


@router.put(
    "/me/step-up-secret",
    responses={
        409: {
            "model": ErrorResponse,
            "description": "It is too long since the sign-in, or the key was used for another",
        },
    },
)
@declare("member", write=True, repeat="key", audit="stepup.registered")
def register_step_up_secret(request: Request, db: Db, asked: StepUpSecret) -> StepUpRegistered:
    """Keep the secret of this phone, or its next one. Only just after a sign-in with a code."""
    secret = _secret_of(asked.secret)
    caller = request.state.caller
    minutes = request.app.state.config_table.integer("step_up_reregister_minutes")
    phone = db.execute(_PHONE, {"session_id": caller.session_id, "minutes": minutes}).one()
    if not phone.has_just_signed_in:
        # Whoever got hold of a token alone could make every later proof with a secret of his own.
        reason, detail = "step_up_reregister_refused", asked_route(request)
        if_taken_back(
            db,
            lambda own: audit.write(
                own, "access.refused", outcome="refused", reason_code=reason, detail=detail
            ),
        )
        raise ApiError(reason)
    kept = db.execute(_KEEP, {"secret": secret, "device_id": caller.device_id}).scalar_one()
    action = "stepup.replaced" if phone.has_one else "stepup.registered"
    audit.write(db, action, subject=("device", caller.device_id))
    return StepUpRegistered(registered_at=kept)


@router.post(
    "/step-up/challenge",
    responses={
        409: {
            "model": ErrorResponse,
            "description": "This phone has registered no secret, or the key was used for another",
        },
        429: {"model": ErrorResponse, "description": "The limit of an hour is reached"},
    },
)
@declare(
    "member",
    write=True,
    repeat="key",
    no_audit_reason="Asking changes nothing. What is confirmed with it is written, and so is "
    "every proof that is refused.",
)
def challenge_step_up(request: Request, db: Db) -> StepUpChallenge:
    """A challenge for one confirmation. A repeat gets the same one."""
    caller = request.state.caller
    config = request.app.state.config_table
    given = new_challenge(
        db,
        config,
        member_id=caller.member_id,
        device_id=caller.device_id,
        session_id=caller.session_id,
    )
    return StepUpChallenge(
        challenge_id=given.id,
        nonce=base64.b64encode(given.nonce).decode(),
        expires_at=given.expires_at,
    )


@probe_router.post("/step-up/probe")
@declare("member", write=True, repeat="key", audit="stepup.probe", step_up=True, test_only=True)
def probe_step_up(
    db: Db, _body: Annotated[object, Body(title="Anything")], answered: StepUp
) -> ProbeAnswer:
    """Ask for a proof and do nothing with it. For tests; live does not have it."""
    audit.write(db, "stepup.probe", subject=("step_up_challenge", answered))
    return ProbeAnswer(ok=True)


def _secret_of(given: SecretStr) -> bytes:
    try:
        secret = base64.b64decode(given.get_secret_value(), validate=True)
    except ValueError:
        raise ApiError("bad_secret") from None
    if len(secret) != SECRET_BYTES:
        raise ApiError("bad_secret")
    return secret
