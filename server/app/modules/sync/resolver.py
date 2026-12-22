"""Who sends: a member who is signed in, or a phone with nothing but its upload credential."""

import uuid
from dataclasses import dataclass
from typing import Any, Literal

from fastapi import Request
from sqlalchemy import Row, text

from app.core.errors import ApiError
from app.core.routes import UPLOAD_CREDENTIAL, Caller, live_session
from app.core.tokens import UPLOAD, token_hash

_HOLDER = text("""
    SELECT d.id AS device_id, d.member_id, m.former_ids,
        d.binding_state = 'bound' AS phone_is_bound,
        m.state = 'active' AND NOT m.frozen AS member_is_active
    FROM device d JOIN member m ON m.id = d.member_id
    WHERE d.upload_credential_hash = :credential_hash
""")


@dataclass(frozen=True, slots=True, kw_only=True)
class Uploader(Caller):
    """The caller, and how the member and the phone stood when the request came.

    former_ids: what this member was called before a restore lost the row. The phone goes on
        writing the ID that it knew (PA-51).
    member_is_active: neither switched off nor a locked owner.
    """

    member_id: uuid.UUID
    device_id: uuid.UUID
    former_ids: frozenset[uuid.UUID] = frozenset()
    auth_mode: Literal["session", "credential"]
    phone_is_bound: bool = True
    member_is_active: bool = True


def uploader_of(request: Request) -> Uploader:
    """The member of a live session, else the holder of the credential, else the first refusal.

    It writes nothing: what a phone is, the server learns at sign-in and check-in (PA-29, PA-32).
    """
    try:
        session = live_session(request)
    except ApiError:
        holder = _holder_of(request)
        if holder is None:
            raise
        return Uploader(
            member_id=holder.member_id,
            device_id=holder.device_id,
            former_ids=frozenset(holder.former_ids),
            auth_mode="credential",
            phone_is_bound=holder.phone_is_bound,
            member_is_active=holder.member_is_active,
        )
    # Live means that the member is active and the phone bound.
    return Uploader(
        member_id=session.member_id,
        device_id=session.device_id,
        session_id=session.id,
        former_ids=frozenset(session.former_ids),
        auth_mode="session",
    )


def _holder_of(request: Request) -> Row[Any] | None:
    credential = request.headers.get(UPLOAD_CREDENTIAL, "")
    if not credential.startswith(UPLOAD):
        return None
    with request.app.state.engine.connect() as connection:
        found: Row[Any] | None = connection.execute(
            _HOLDER, {"credential_hash": token_hash(credential)}
        ).one_or_none()
    return found
