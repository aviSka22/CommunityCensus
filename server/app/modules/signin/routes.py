"""Signing in with a one-time code, renewing a session, ending it."""

import uuid
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import Header, Request, Response, status
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from app.core.errors import ErrorResponse
from app.core.keyed_hash import keyed_hash
from app.core.request.client_headers import client_fields
from app.core.routes import Db, address_key, declare, gated_router
from app.modules.signin import otp, sessions
from app.modules.signin.devices import Held, Phone
from app.modules.signin.limits import Asker
from app.modules.signin.signing_in import Attempt, sign_in

router = gated_router("/signin", "signin")

type Mobile = Annotated[
    str, Field(pattern=r"^[0-9]{10}$", description="Ten digits, without the country code")
]
type InstallId = Annotated[
    uuid.UUID, Header(alias="X-Install-Id", description="Made once by each installation")
]
_SHORT = Field(max_length=100)

_NOT_INVITED = "This number may not sign in, for whatever reason"
_STATES = "Switched off, locked, or signed in on another phone"


class _Asked(BaseModel):
    model_config = ConfigDict(extra="forbid")


class OtpRequest(_Asked):
    """Ask for a code."""

    mobile: Mobile


class OtpSent(BaseModel):
    """A code is on its way."""

    resend_after_seconds: int
    expires_in_seconds: int


class OtpVerification(_Asked):
    """The code, what the phone is, and what it holds of an earlier sign-in with this number."""

    mobile: Mobile
    code: Annotated[str, Field(pattern=r"^[0-9]{6}$")]
    language: Literal["kn", "en"]
    has_upload_credential: bool
    platform: Literal["android", "ios"]
    os_version: Annotated[str, _SHORT]
    model: Annotated[str, _SHORT]
    member_id: uuid.UUID | None = None
    device_id: uuid.UUID | None = None
    device_code: Annotated[str | None, _SHORT] = None


class RenewedSession(BaseModel):
    """A new pair of tokens. The earlier refresh token works until this one is first used."""

    access_token: str
    access_expires_in: int = Field(description="In seconds")
    refresh_token: str
    server_time: AwareDatetime


class SignedInSession(RenewedSession):
    """What the phone keeps from now on."""

    member_id: uuid.UUID = Field(description="The phone's own, when it is or was this member's")
    name: str | None
    device_id: uuid.UUID
    device_code: str
    upload_credential: str | None = Field(description="Only when a new one was made")
    first_on_this_phone: bool


class SessionRenewal(_Asked):
    """The refresh token that was used last, or one that came in exchange for it."""

    refresh_token: Annotated[str, _SHORT]


@router.post(
    "/otp/request",
    status_code=status.HTTP_202_ACCEPTED,
    responses={
        403: {"model": ErrorResponse, "description": _NOT_INVITED},
        429: {"model": ErrorResponse, "description": "A limit is reached"},
        503: {"model": ErrorResponse, "description": "The SMS could not be sent"},
    },
)
@declare(
    "public",
    write=True,
    repeat="key",
    audit="otp.sent",
    answer_floor="otp_answer_floor_ms",
)
def request_otp(request: Request, db: Db, asked: OtpRequest, install_id: InstallId) -> OtpSent:
    """Send a code to a number that may sign in. Every other number gets one and the same answer."""
    asker = Asker(_mobile_key(request, asked.mobile), install_id, address_key(request))
    wait = otp.send_code(db, request.app.state.otp, asked.mobile, asker)
    return OtpSent(resend_after_seconds=wait, expires_in_seconds=otp.LIFE_SECONDS)


@router.post(
    "/otp/verify",
    responses={
        403: {"model": ErrorResponse, "description": _NOT_INVITED},
        422: {"model": ErrorResponse, "description": "The code is wrong, old, used or used up"},
    },
)
@declare(
    "public",
    write=True,
    repeat="natural",
    repeat_reason="A repeat with the same key gets new secrets for the same sign-in, and the "
    "secrets of the lost answer end. A stored first answer would hold them in the clear.",
    audit="session.started",
)
def verify_otp(
    request: Request,
    db: Db,
    asked: OtpVerification,
    install_id: InstallId,
    key: Annotated[str, Header(alias="Idempotency-Key", min_length=8, max_length=64)],
) -> SignedInSession:
    """Sign in on this phone. An earlier phone of the member is replaced."""
    done = sign_in(
        db,
        request.app.state.otp,
        request.app.state.sessions,
        Attempt(
            mobile=asked.mobile,
            mobile_key=_mobile_key(request, asked.mobile),
            code=asked.code,
            language=asked.language,
            repeat_key=key,
            phone=Phone(
                install_id,
                asked.platform,
                asked.os_version,
                asked.model,
                client_fields(request.headers).get("app_version"),
                asked.has_upload_credential,
            ),
            held=Held(asked.member_id, asked.device_id, asked.device_code),
        ),
    )
    return SignedInSession(
        **_as_answer(done.tokens).model_dump(),
        member_id=done.member_id,
        name=done.name,
        device_id=done.device.id,
        device_code=done.device.code,
        upload_credential=done.device.upload_credential,
        first_on_this_phone=done.first_on_this_phone,
    )


@router.post(
    "/refresh",
    responses={
        401: {"model": ErrorResponse, "description": "The session is over"},
        403: {"model": ErrorResponse, "description": _STATES},
    },
)
@declare(
    "public",
    write=True,
    repeat="natural",
    repeat_reason="The last-used token still works, and so does every token given for it, "
    "until one of those is first used.",
    no_audit_reason="It happens many times a day for each phone and says nothing new. A retired "
    "token is written as session.token_reuse.",
)
def refresh_session(request: Request, db: Db, asked: SessionRenewal) -> RenewedSession:
    """New tokens. The access token may have expired, so the refresh token says who asks."""
    return _as_answer(sessions.renew_session(db, request.app.state.sessions, asked.refresh_token))


@router.post("/end", status_code=status.HTTP_204_NO_CONTENT)
@declare(
    "member",
    write=True,
    repeat="natural",
    repeat_reason="A session ends once. A repeat is refused as over, and changes nothing.",
    audit="session.ended",
)
def end_session(request: Request, db: Db) -> Response:
    """Sign out on this phone. The upload credential goes on working."""
    sessions.end_session(db, request.state.caller.session_id, "signed_out")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _mobile_key(request: Request, mobile: str) -> str:
    return keyed_hash(request.app.state.settings.identifier_hash_key, mobile)


def _as_answer(tokens: sessions.Tokens) -> RenewedSession:
    return RenewedSession(
        access_token=tokens.access_token,
        access_expires_in=tokens.access_expires_in,
        refresh_token=tokens.refresh_token,
        server_time=datetime.now(UTC),
    )
